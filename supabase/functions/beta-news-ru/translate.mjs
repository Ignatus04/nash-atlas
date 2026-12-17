export function parseTranslations(text,rows){
  const valid=new Map();
  if(typeof text!=="string")return valid;
  let obj;
  try{obj=JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""))}catch{return valid}
  const digits=s=>(s.match(/\d+/g)||[]).sort().join(",");
  rows.forEach(({original},i)=>{
    const value=obj?.[i];
    if(typeof value!=="string")return;
    const ru=value.trim();
    if(ru.length<6||ru.length>430||!/[а-яё]{3}/i.test(ru)||/[<>\n\r]|https?:|\[.*\]\(/i.test(ru)||digits(ru)!==digits(original))return;
    valid.set(i,ru);
  });
  return valid;
}
