// Simplify shared TopoJSON arcs once per file, before decoding country polygons.
// Keep junctions and use integer coordinates so adjacent files agree exactly.
const fs = require("node:fs");
const path = require("node:path");
const root = process.argv[2];
const target = path.join(root, "borders-regional");
fs.mkdirSync(target, {recursive:true});

function simplify(arc, tolerance) {
  if (arc.length <= 4) return arc;
  let x=0, y=0;
  const points = arc.map(([dx,dy]) => [x+=dx,y+=dy]);
  const keep = new Set([0,points.length-1]);
  const stack = [[0,points.length-1]];
  while (stack.length) {
    const [a,b] = stack.pop();
    const [ax,ay] = points[a];
    const dx=points[b][0]-ax, dy=points[b][1]-ay;
    const length=dx*dx+dy*dy;
    let best=tolerance*tolerance, split=-1;
    for (let i=a+1;i<b;i++) {
      const px=points[i][0]-ax, py=points[i][1]-ay;
      const t=length ? Math.min(1,Math.max(0,(px*dx+py*dy)/length)) : 0;
      const distance=(px-t*dx)**2+(py-t*dy)**2;
      if (distance>best) { best=distance; split=i; }
    }
    if (split>=0) {
      keep.add(split);
      stack.push([a,split],[split,b]);
    }
  }
  // Preserve tiny islands and narrow polygons made of two opposing arcs.
  if (keep.size<4) return arc;
  x=0; y=0;
  return [...keep].sort((a,b)=>a-b).map(i=>{
    const [nx,ny]=points[i];
    const delta=[nx-x,ny-y];
    x=nx; y=ny;
    return delta;
  });
}
// A small ring can flip winding after simplification. D3 then fills the
// complement of the island, covering the whole map. Restore original arcs
// (including shared ones) and recheck all affected polygons before publishing.
const topojson=require("topojson-client");
async function build(){
  const {geoArea}=await import("d3");
  const ringArea=(t,ring)=>geoArea(topojson.feature(t,{type:"Polygon",arcs:[ring]}));
  for (const name of fs.readdirSync(path.join(root,"borders"))) {
    const source=JSON.parse(fs.readFileSync(path.join(root,"borders",name),"utf8"));
    const tolerance=0.003/Math.max(...source.transform.scale);
    const topology={...source,arcs:source.arcs.map(arc=>simplify(arc,tolerance))};
    const rings=[];
    for(const g of source.objects.countries.geometries){
      const polygons=g.type==="Polygon"?[g.arcs]:g.arcs;
      for(const polygon of polygons)for(const ring of polygon)rings.push(ring);
    }
    let changed;
    do{
      changed=false;
      for(const ring of rings){
        const indices=ring.map(i=>i<0?~i:i);
        if(indices.every(i=>topology.arcs[i]===source.arcs[i]))continue;
        const area=ringArea(topology,ring);
        if(area>0 && (area>2*Math.PI)===(ringArea(source,ring)>2*Math.PI))continue;
        for(const i of indices)topology.arcs[i]=source.arcs[i];
        changed=true;
      }
    }while(changed);
    for(const feature of topojson.feature(topology,topology.objects.countries).features){
      if(!(geoArea(feature)<2*Math.PI))throw Error("Invalid regional fill: "+name+" "+feature.properties.k);
    }
    fs.writeFileSync(path.join(target,name),JSON.stringify(topology));
  }
}
build().catch(error=>{console.error(error);process.exitCode=1});
