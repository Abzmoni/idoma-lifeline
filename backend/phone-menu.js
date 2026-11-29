const TYPES = ['shelter', 'water', 'medical', 'food', 'safe_zone'];
const AREAS = [
  ['Otukpo', [['Town centre',7.1904,8.1345],['Main market',7.193,8.138],["St Mary's Church",7.195,8.125],['Central School',7.1945,8.131],['Town Hall',7.190,8.135],['Methodist School',7.188,8.142]]],
  ['Apa / Agatu', [['Apa',7.5833,7.8333],['Ugbokpo',7.65,7.9],['Agatu',7.8856,7.9136],['Obagaji',7.93,7.87]]],
  ['Other towns', [['Adoka',7.161,7.93],['Ugbokolo',6.985,7.98],['Oju',6.85,8.4167],['Igumale',6.8,7.9667],['Okpoga',7.05,7.8],['Otukpa',7.1,7.65],['Ide kpa / Ohimini',7.38,8.0]]],
];
const menu = (title, labels) => title+'\n'+labels.map((s,i)=>`${i+1}. ${s}`).join('\n')+'\n0. Back';
// Invalid entries leave the person on the same screen. History is replayed so
// USSD does not depend on in-memory server sessions.
function selection(inputs, lang='en') {
  const path=[];let invalid=false;
  for(const input of inputs){
    if(input==='0'){path.pop();invalid=false;continue;}
    const max=path.length===0?5:path.length===1?AREAS.length:path.length===2?AREAS[path[1]-1][1].length:0;
    const n=/^[1-9]$/.test(input)?Number(input):0;
    if(n<1||n>max){invalid=true;continue;}
    path.push(n);invalid=false;
  }
  const pcm=lang==='pcm';
  let screen;
  if(path.length===0)screen=menu(pcm?'Wetin you need?':'What do you need?',pcm?['Place to stay','Water','Hospital','Food','Safe place']:['Shelter','Water','Medical','Food','Safe Zone']);
  else if(path.length===1)screen=menu(pcm?'Which area you dey?':'Choose your area:',AREAS.map(x=>x[0]));
  else if(path.length===2)screen=menu(pcm?'Which place near you?':'Choose nearest landmark:',AREAS[path[1]-1][1].map(x=>x[0]));
  else {const [name,lat,lng]=AREAS[path[1]-1][1][path[2]-1];return {path,type:TYPES[path[0]-1],place:{name,lat,lng}};}
  return {path,screen:(invalid?(pcm?'Choose number for this list.\n':'Choose a number from this list.\n'):'')+screen};
}
module.exports={selection};
