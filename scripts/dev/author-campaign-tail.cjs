const fs = require('node:fs');
const assert = require('node:assert/strict');
const { CAMPAIGN, campaignScore } = require('../../.dev/core/core/campaign');
const { LEVEL_COUNT, parseLevelPack } = require('../../.dev/core/core/level-pack');
const { FIRST_LEVELS } = require('../../.dev/core/core/levels');
const { solve, initialBoard } = require('../../.dev/core/core/board');
const { verifyCampaignSlice } = require('./verify-campaign.cjs');
const { animal, borrowing, portal, spring, solo } = require('./author-campaign-first.cjs');

const vec = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const arrows = ['>','↘','v','↙','<','↖','^','↗'];
const pt = ([x,y]) => ({ x,y });
const key = ([x,y]) => x+','+y;
const dir = ([x,y],[u,v]) => arrows[vec.findIndex(([dx,dy])=>dx===Math.sign(u-x)&&dy===Math.sign(v-y))];
const kinds = 'abcd';
const rings = [45, 90, 135, 180, 225, 270, 315];

function moduleOf(width, height, animals, floors = [], extra = [], crates = []) {
  return { width, height, animals, floors, extra, crates };
}

function bend(degrees, length, kind) {
  if (degrees===180) return moduleOf(4,4,
    [animal(kind,[[0,0],[1,0]],length>4?[2,2]:[0,2])],[
      {type:'portal',at:[1,0],to:[1,1],variant:'near',intent:'传送到回头路中段，留出原路折返的余量'},
      {type:'turn',at:[3,1],degrees:180,intent:'掉头走过圆环出口，进入另一侧屋道'},
    ],[[[1,1],[3,1],[0,1],[0,2],...(length>4?[[2,2]]:[])],[[3,1],[3,2]]]);
  // Only the painted exit matching the new arrow leads home. The other outgoing
  // edge prevents the ordinary corner rule from turning the animal for free.
  const edge = 4;
  for (let pivot = 1; pivot < length - 1; pivot++) {
    const paths = [];
    const walk = (path, heading, occupied) => {
      if (paths.length) return;
      if (path.length === length + 1) { paths.push(path); return; }
      for (const [dx,dy] of vec) {
        const index = vec.findIndex(([x,y])=>x===dx&&y===dy);
        if (path.length === pivot + 1 ? index !== (heading+degrees/45)%8 :
            ((heading === index) || (dx && dy))) continue;
        for (const steps of (dx && dy ? [1] : [2,1])) {
          const [x,y] = path.at(-1);
          const cells = Array.from({length:steps},(_,i)=>[x+dx*(i+1),y+dy*(i+1)]);
          if (cells.some(([u,v])=>u<0||v<0||u>=edge||v>=edge) || cells.some(p=>occupied.has(key(p)))) continue;
          walk([...path,cells.at(-1)], index, new Set([...occupied,...cells.map(key)]));
        }
      }
    };
    for(let y=0;y<edge&&!paths.length;y++) for(let x=0;x<edge&&!paths.length;x++) walk([[x,y]],-1,new Set([key([x,y])]));
    if (!paths.length) continue;
    const path = paths[0], at = path[pivot], [x,y]=at;
    const decoy = vec.filter(([dx,dy])=>!dx||!dy).map(([u,v])=>[x+u,y+v])
      .find(([u,v])=>u>=0&&v>=0&&u<edge&&v<edge&&dir(at,[u,v])!==dir(at,path[pivot+1]));
    if (!decoy) continue;
    return moduleOf(edge,edge,[animal(kind,path)], [{type:'turn', at, degrees, intent:'看地面的旋转角度，再沿新的箭头离开'}], [[at,decoy]]);
  }
  throw Error('Missing turn pattern: '+degrees+'/'+length);
}

function combo(kind, skill, tier=0) {
  const deep=tier>0, landing=deep?3:2, portalY=deep?2:3;
  const tail=[[1,portalY],[0,portalY],...(tier>1?[[0,1]]:[])];
  return moduleOf(4,4,[animal(kind,[[0,0],[2,0]],tail.at(-1))], [
    {type:'spring', at:[2,0], launch:[2,landing], distance:landing, intent:'先从左侧助跑，借弹簧进入转纹小道'},
    {type:'turn', at:[3,landing], degrees:deep?270:90, intent:'沿转纹指向的离开方向走到圆环'},
    {type:'portal', at:[3,portalY], to:[1,portalY], variant:'near', intent:'跨过空隙，进入最后一段归途'},
  ], [[[2,landing],[3,landing],[3,portalY]],[[3,landing],[2,landing]],tail],
  skill ? [{at:[1,0], owner:0, intent:'兔子跳过木箱，落到弹簧起点'}] : []);
}

function crossSkill() {
  return moduleOf(5,4,[
    animal('b',[[2,0],[1,0],[1,3],[3,3],[3,2]]),
    animal('d',[[0,0],[0,2],[4,2],[4,0],[3,0]]),
  ],[],[],[{at:[1,2],owner:0,intent:'熊拆掉占据交叉路的木箱，右侧归途向伙伴开放'}]);
}

function split(a,b, third = false) {
  const items=[
    animal(a,[[2,0],[0,0],[0,1],[3,1]],[3,2]),
    animal(b,[[5,0],[5,1],[4,1],[4,0],[3,0],[3,1]],[4,2]),
  ];
  const exits=[
    {from:[2,1],to:[5,2],towards:[4,2]},
    {from:[3,0],to:[4,2],towards:[4,3]},
  ];
  const unused = [...kinds].filter(kind=>kind!==a&&kind!==b);
  if (third) {
    items.push(animal(unused[0],[[0,3],[0,2],[1,2],[1,3],[3,3],[3,1]],[5,3]));
    exits.push({from:[3,2],to:[5,3],towards:[4,3]});
  }
  return moduleOf(6,third?4:3,items,
    [{type:'fork', at:[3,1], exits, uses:items.length, intent:'先让需要经过出口的动物走，再让小屋就在出口的伙伴进入'}],
    [[[5,2],[3,2]]]);
}

function authorLevel(number, section, theme, guide, placements, settings = {}) {
  const side = section.boardSize ?? settings.side;
  const cells = Array.from({length:side},()=>Array(side).fill('.'));
  const floors = [], roads = [], animals = [], pendingCrates = [], pendingCages = [];
  const place = ([m,left,top,rotation=0]) => {
    const transform = ([x,y]) => {
      const [u,v]=[[x,y],[m.height-1-y,x],[m.width-1-x,m.height-1-y],[y,m.width-1-x]][rotation];
      assert.ok(u+left<side && v+top<side, number+' out of canvas');
      return [u+left,v+top];
    };
    const set = (p,token) => {
      const [x,y]=p;
      assert.equal(cells[y][x],'.',number+' overlapping at '+key(p));
      cells[y][x]=token;
    };
    const add = path => roads.push(path.map(transform).map(key).join(' '));
    const local = m.animals.map(a => {
      const start = transform(a.path[0]);
      const state = {start, path:a.path.map(transform)};
      animals.push(state);
      set(start,a.kind+dir(start,state.path[1]));
      set(transform(a.home),a.kind);
      add(a.path);
      return state;
    });
    for (const route of m.extra) add(route);
    for (const {at,to,launch,exits,degrees,...props} of m.floors) {
      const origin = transform(at);
      const floor = {...props,...pt(origin),id:props.type+'-'+(floors.length+1),uses:props.uses??1};
      if (to) floor.to=pt(transform(to));
      if (launch) floor.direction=dir(origin,transform(launch));
      if (degrees) floor.degrees=degrees;
      if (exits) floor.exits=Object.fromEntries(exits.map(({from,to,towards})=>
        [dir(transform(from),origin),{to:pt(transform(to)),facing:dir(transform(to),transform(towards))}]));
      floors.push(floor);
      if (props.type==='portal' || props.type==='fork') local[0].switch = floor.to ?? Object.values(floor.exits)[0].to;
    }
    for (const crate of m.crates ?? []) {
      const at=transform(crate.at);
      set(at,'*');
      pendingCrates.push({at,owner:local[crate.owner],intent:crate.intent});
    }
    return local;
  };
  const groups=placements.map(place);
  for(const {from,to,at} of settings.cages??[]) {
    const source=groups[from][0], target=groups[to][0];
    const point=at ? pt(at) : source.switch;
    assert.ok(point,'No switch for group '+from);
    pendingCages.push({source,target,point});
  }
  animals.sort((a,b)=>a.start[1]-b.start[1]||a.start[0]-b.start[0]);
  const id = item => 'p'+animals.indexOf(item);
  const obstacleDesign=pendingCrates.map(({at,owner,intent},i)=>({id:'crate-'+i,...pt(at),piece:id(owner),intent}));
  const partnerships=pendingCages.map(({source,target,point},i)=>({id:'cage-'+i,type:'cage',...point,
    piece:id(source),opens:id(target),intent:'伙伴到达机关后才能打开木笼'}));
  const raw={
    id:'window-'+String(number).padStart(2,'0'),version:16,rows:cells.map(r=>r.join(' ')),roads,floors,obstacleDesign,partnerships,
    difficulty:{isTutorial:Boolean(section.tutorial),guide,hint:guide,
      ...(settings.skills ? {skills:settings.skills,jumpRequiresObstacle:true}:{}),
      campaign:{block:section.number, score:8,theme}}, ...(settings.practice?{practice:settings.practice}:{})
  };
  return finish(raw, section, settings.slack);
}

function finish(raw, section, slack=3) {
  const [draft] = parseLevelPack([raw]);
  const solved = solve(draft,undefined,300000);
  if (solved.status !== 'solved' && process.env.CAMPAIGN_DEBUG) {
    const {roadGroups}=require('../../.dev/core/core/roads');
    console.error(roadGroups(draft,initialBoard(draft)).map(part=>({
      animals:part.board.pieces, outcome:solve(part.level,part.board,300000),
    })));
    fs.writeFileSync('.dev/campaign-debug.json',JSON.stringify(raw,null,2));
  }
  assert.equal(solved.status,'solved',raw.id+' draft');
  const length=solved.actions.length;
  Object.assign(raw.difficulty,{par:length,limit:length+slack,reference:solved.actions});
  if(section.tutorial) raw.difficulty.campaign.score=campaignScore(length,0);
  const [level]=parseLevelPack([raw]);
  raw.difficulty.campaign.score=verifyCampaignSlice([level],{draftScore:true})[0].score;
  return raw;
}

const preset = (rows, guide, extra = {}) => ({ rows, difficulty: { isTutorial:true,guide,hint:guide }, floors:[], ...extra });
const tile = (type, x,y, props) => ({type,id:type,x,y,uses:1,intent:'演练当前机制',...props});
const turnLesson=()=>preset(['c> . . .','. . . .','. . . c','. . . .'],'圆纹把箭头顺时针转 45°，再点一次沿斜线回家。',{
  roads:['0,0 1,0 3,2','1,0 2,0'],floors:[tile('turn',1,0,{degrees:45})],
});
const skillLesson=()=>preset(['a> * . a','b> * . b','. . . .','. . . .'],'长按松手，小兔跳箱，小熊拆箱，再点它们回家。',{
  roads:['0,0 3,0','0,1 3,1'], difficulty:{isTutorial:true,guide:'长按松手，小兔跳箱，小熊拆箱，再点它们回家。',skills:['jump','break'],jumpRequiresObstacle:true},
});
const forkLesson=()=>preset(['. . bv . b','. . . . .','c> . . . .','. . . . .','c . a^ . a'],'从不同方向进入同一枚分支，观察三个出口。',{
  roads:['0,2 2,2','2,4 2,2','2,0 2,2'],
  floors:[tile('fork',2,2,{uses:3,exits:{'>':{to:{x:0,y:4},facing:'>'},'^':{to:{x:4,y:4},facing:'>'},v:{to:{x:4,y:0},facing:'>'}}})],
});
const cageLesson=()=>preset(['a> . . a','b> . . b','. . . .','. . . .'],'先让上方小兔踩到机关，再移动笼中的小熊。',{
  roads:['0,0 3,0','0,1 3,1'], partnerships:[{type:'cage',id:'lesson-cage',x:1,y:0,piece:'p0',opens:'p1',intent:'让上方伙伴先踩机关'}],
});

const practices = {
  31:()=>preset(['c> . . .','. . . .','. . . .','. . . c'],'转纹改变箭头后，接着滑向斜线尽头的圆环。',{
    roads:['0,0 1,0 3,2','1,0 2,0'],
    floors:[tile('turn',1,0,{degrees:45}),tile('portal',3,2,{to:{x:3,y:3},variant:'near'})],
  }),
  42:()=>{
    const raw=skillLesson();
    raw.rows=['a> * . .','b> * . b','. . a .','. . . .'];
    raw.roads=[...raw.roads,'2,0 2,2'];
    raw.floors=[tile('turn',2,0,{degrees:90})];
    raw.difficulty.guide='松手让小兔跳上转纹，换方向后再点它。小熊先拆箱，再沿原路走。';
    return raw;
  },
  53:()=>{
    const raw=forkLesson();
    raw.rows=['. . bv . .','. . . . b','c> . . . .','. . . . .','c . a^ . a'];
    raw.roads.push('3,0 4,0');
    raw.floors[0].exits.v.to={x:3,y:0};
    raw.floors.push(tile('portal',4,0,{to:{x:4,y:1},variant:'near'}));
    raw.difficulty.guide='上方小熊从分支出来后，再走一次圆环。';
    return raw;
  },
  64:()=>preset(['a> . . .','. . . a','b> . . b','. . . .'],'小兔从圆环落到开关，再送小熊回家。',{
    roads:['0,0 1,0','2,1 3,1','0,2 3,2'],
    floors:[tile('portal',1,0,{to:{x:2,y:1},variant:'near'})],
    partnerships:[{type:'cage',id:'ring-cage',x:2,y:1,piece:'p0',opens:'p1',intent:'圆环出口上的机关打开下方木笼'}],
  }),
};

function lesson(number, section, make) {
  const raw=make();
  raw.id='window-'+number; raw.version=16;
  raw.difficulty.campaign={block:section.number,score:8,theme:raw.difficulty.guide};
  return finish(raw,section);
}

function integration(raw) {
  const [level]=parseLevelPack([{...raw,id:'integration',version:16}],true);
  const solved=solve(level);
  assert.equal(solved.status,'solved','Integration could not be solved');
  Object.assign(raw.difficulty,{reference:solved.actions,par:solved.actions.length,limit:solved.actions.length+3});
  return raw;
}

const lessons = {30:turnLesson,41:skillLesson,52:forkLesson,63:cageLesson};
function challenge(number, section) {
  const i=number-section.from;
  const k=j=>kinds[(i+j)%4];
  const alternatingAngles=rings.filter(angle=>angle!==90);
  const angles=[0,1,2].map(j=>alternatingAngles[(j+i)%alternatingAngles.length]);
  const wet = j=>borrowing(true,k(j),k(j+1));
  const skill=section.number>=12;
  const forks=section.number>=14;
  const cages=section.number>=16;
  let layout;
  if (!forks) {
    layout=[
      [wet(0),0,0],[wet(2),5,0],
      [skill ? solo(i>=7,k(0)) : bend(angles[0],4,k(0)),10,0],
      [skill ? crossSkill() : bend(angles[1],4+Number(i>=4),k(1)),0,4],
      [bend(angles[2],4+Number(i>=6),k(2)),5,4],
      [skill ? combo('a',true) : spring(i>=5,k(3)),section.boardSize-4,4],
      [combo(skill?'a':k(3),skill,skill&&i>=4?1:0),0,8],
      [combo(skill?'a':k(0),skill,skill&&i>=5?2:0),5,8],
      [skill ? combo(k(1),false,i>=6?2:0) : portal(i>=8,k(1)),section.boardSize-4,8],
    ];
    if(!skill) layout.splice(2,1);
  } else {
    layout=[
      [split(k(0),k(1)),0,0],[split(k(2),k(3)),6,0],
      [split(k(1),k(2),cages||i>=3),0,3],[split(k(3),k(0),cages||i>=7),6,3],
      [wet(0),0,cages?8:7],[wet(2),5,cages?8:7],[crossSkill(),10,cages?8:7],
      [combo('a',true,cages?2:i>=1?1:0),0,cages?12:11],[combo('a',true,cages||i>=5?2:0),5,cages?12:11],
      [combo(k(3),false,i>=(cages?4:8)?2:0),10,cages?12:11],
    ];
  }
  for (const placement of layout) {
    if (placement[0].width===4 && placement[0].height===4) placement[3]=(i+placement[1]+placement[2])%4;
    if (placement[0].floors.some(floor=>floor.type==='fork')) placement[3]=i%2?2:0;
  }
  return authorLevel(number,section, forks ? (cages?'木笼接力':'分支小径')+' '+(i+1) :
    (skill?'林间搭档':'跟着转纹走')+' '+(i+1),
    cages?'先找机关和伙伴的路线。圆环落点也能接到木笼开关。':
    forks?'同一分支的入口不同，出口也不同。先让需要经过出口的动物走。':
    skill?'让小兔跳过箱子，再用小熊拆掉横在伙伴路上的箱子。':'看清旋转后的箭头，先留好伙伴的停点。',
    layout,{skills:skill?['jump','break']:undefined,practice:practices[number]?integration(practices[number]()):undefined,
      slack:i===6?6:3,cages:cages?[{from:7,to:0},{from:8,to:1},{from:9,to:2},{from:3,to:4}]:undefined});
}

function generate(to=70,from=30) {
  return Array.from({length:to-from+1},(_,i)=>{
    const n=i+from;
    const section=CAMPAIGN.find(item=>item.from<=n&&n<=item.to);
    try { return lessons[n]?lesson(n,section,lessons[n]):challenge(n,section); }
    catch(error) {error.message='Level '+n+': '+error.message;throw error;}
  });
}
if (require.main===module) {
  const ranges=process.argv.slice(2).filter(arg=>arg!=='--install');
  const to=Number(ranges[0]??LEVEL_COUNT), from=Number(ranges[1]??30);
  const output=generate(to,from);
  verifyCampaignSlice(parseLevelPack(output));
  fs.writeFileSync('.dev/campaign-tail-candidate.json',JSON.stringify(output,null,2)+'\n');
  console.log('Verified',output.length,'levels.');
  if (process.argv.includes('--install')) {
    assert.ok(from===30&&to===LEVEL_COUNT,'Install requires the complete released range');
    const file='assets/levels-extra/ordinary.json';
    const prefix=JSON.parse(fs.readFileSync(file,'utf8')).slice(0,26);
    assert.equal(prefix.at(-1).id,'window-29');
    const relay=require('./author-campaign-first.cjs').levels.find(level=>level.id==='window-06');
    const result=[...prefix.map(level=>level.id===relay.id?relay:level),...output];
    const compiled=[...FIRST_LEVELS,...parseLevelPack(result)];
    assert.equal(compiled.length,LEVEL_COUNT);
    compiled.forEach((level,i)=>assert.equal(level.id,'window-'+String(i+1).padStart(2,'0')));
    verifyCampaignSlice(compiled);
    fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');
  }
}
module.exports={generate};
