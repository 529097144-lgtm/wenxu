
(function (global) {
"use strict";
const {block,blank} = global.Wenxu;
const lake = "assets/mountain-lake.webp";
const categories = [["all","全部"],["heading","标题"],["text","正文"],["image","图片"],["layout","布局"],["svg","SVG"],["component","组件"],["article","整篇"]];
const themes = ["#31564b","#346b84","#84584b","#5f577b","#8a6835","#303f3a"];
const list = [
  ["heading-line","heading","左线标题","title","#e6eee5","heading",{text:"山水之间"}],
  ["quote-editorial","text","留白引文","quote","#f3ece0","quote",{variant:"editorial",text:"慢一点，再慢一点。"}],
  ["photo-wide","image","横幅插图","image","#e2ece9","image",{src:lake,ratio:"wide",alt:"晨雾下的山湖"}],
  ["heading-label","heading","色块小标题","title","#e2ebe4","heading",{variant:"label",text:"本期看点"}],
  ["fold-reveal","svg","点击展开 / 折叠","fold","#e8efe8","fold",{label:"点击展开",text:"在这里写下读者点开后才能看到的内容。"}],
  ["motion-wave","svg","波浪动效","motion","#e7eee5","motion",{effect:"wave",text:"山色静，湖有声"}],
  ["imagefx-transform","svg","点击转换图片","image","#e1ebe3","imagefx",{variant:"transform"}],
  ["imagefx-expand","svg","点击展开图片","fold","#e4eee5","imagefx",{variant:"expand"}],
  ["imagefx-switch","svg","点击切换多图","columns","#e3ede7","imagefx",{variant:"switch"}],
  ["imagefx-swipe","svg","左右滑动换图","columns","#e4ebf6","imagefx",{variant:"swipe"}],
  ["card-soft","component","浅底提示卡","card","#e9eee1","card",{}],
  ["columns","layout","双栏布局","columns","#ece9e1","columns",{}],
  ["paragraph","text","基础正文","lines","#eef1e9","paragraph",{}],
  ["heading-center","heading","居中章节标题","title","#efe9de","heading",{variant:"center",text:"章节标题"}],
  ["heading-plain","heading","简约标题","title","#e9efee","heading",{variant:"plain",text:"请输入标题"}],
  ...Object.entries(global.Wenxu.headingArtwork).map(([variant,style])=>["heading-"+variant,"heading",style.name,"decorated-title",style.background,"heading",{variant,text:style.name}]),
  ["quote-simple","text","左线引用","quote","#eceee5","quote",{}],
  ["card-outline","component","细框信息卡","card","#eee8df","card",{variant:"outline",label:"活动信息"}],
  ["card-dark","component","深色信息卡","card","#dce8dd","card",{variant:"dark",label:"重点提示"}],
  ["image-upload","image","单张图片","columns","#e9eee5","image",{}],
  ...Object.entries(global.Wenxu.photoFrames).map(([frame,style])=>["frame-"+frame,"image",style.name,"photo-frame",style.mat,"image",{frame,ratio:frame==="paper"?"square":"classic"}]),
  ["image-square","image","方形插图","image","#e9eee5","image",{src:lake,ratio:"square",alt:"群山环绕的湖面"}],
  ["image-swipe","image","左右滑动图集","columns","#e1ece8","gallery",{variant:"swipe"}],
  ["image-grid","image","双列图集","columns","#e8ecda","gallery",{variant:"grid"}],
  ["image-stack","image","纵向图集","columns","#f1ebe2","gallery",{variant:"stack"}],
  ["layout-rule","layout","细线分隔","rule","#eff2ea","divider",{}],
  ["layout-short","layout","短线分隔","rule","#efe9df","divider",{variant:"short"}],
  ["layout-dots","layout","点状分隔","dots","#e6eee8","divider",{variant:"dots"}],
  ["layout-gap","layout","段落留白","rule","#f2f2ea","spacer",{}],
  ["layout-table","layout","双列表格","columns","#e5ecdf","table",{}],
  ["list-bullet","text","项目列表","lines","#e8eee6","list",{}],
  ["list-number","text","编号列表","lines","#e6ede5","list",{variant:"number"}],
  ["component-link","component","链接按钮","fold","#e8ede2","button",{}],
  ["motion-pulse","svg","呼吸动效","motion","#ebe7ef","motion",{effect:"pulse",text:"轻轻呼吸"}],
  ["motion-float","svg","漂浮动效","motion","#efeee2","motion",{effect:"float",text:"一片叶子的旅行"}],
  ["motion-fade","svg","淡入淡出","motion","#ecede3","motion",{effect:"fade",text:"光影时刻"}],
  ["motion-wipe","svg","描线动效","motion","#e8ece3","motion",{effect:"wipe",text:"从这里开始"}],
  ["motion-swap","svg","点击切换图片","image","#e2ece9","swap",{}],
  ["motion-custom","svg","粘贴 SVG 源码","code","#e9ede7","svg",{}],
  ["html","component","HTML 源码区块","code","#e9ede7","html",{}]
].map(([id,category,name,mini,tone,type,values])=>({id,category,name,mini,tone,type,values}));

const editions = [
  {id:"article-travel",name:"旅行手记",mini:"image",tone:"#dbe5da",style:"#31564b",title:"在山水之间，给自己留一点空白",kicker:"山野手记",profile:"文序编辑部",summary:"把脚步放慢，在湖畔度过一个安静的清晨。",blocks:[
    ["image",{src:lake,ratio:"wide",alt:"晨雾、群山和湖面",caption:""}],
    ["paragraph",{text:"顺着山路走到湖边时，雾还没有散。远山退成了几层深浅不一的绿，湖面把它们一层层接住。我们谁也没说话，只听风从身后吹过去。",style:{color:"#44594d",gap:19}}],
    ["heading",{text:"把时间留给山和湖",variant:"line"}],
    ["paragraph",{text:"有些地方不需要列行程。在岸边走一走，等一朵云挪开，就能看到水的颜色慢慢变亮。"}],
    ["quote",{text:"安静也可以是一种值得安排的行程。",variant:"editorial"}],
    ["fold",{label:"查看路线小记",text:"沿湖边木栈道步行约二十分钟。清晨雾大，记得带一件轻便的外套。"}],
    ["motion",{text:"山色静，湖有声",effect:"wave",duration:3.2}],
    ["divider",{variant:"dots"}]
  ]},
  {id:"article-event",name:"活动通知",mini:"title",tone:"#e8ebd9",style:"#476448",title:"周末读书会报名",kicker:"活动通知",summary:"活动安排、报名方式与常见问题。",blocks:[
    ["card",{label:"活动时间",text:"填写日期与时间；填写活动地点。",variant:"outline"}],
    ["heading",{text:"活动流程",variant:"label"}],["list",{variant:"number"}],
    ["heading",{text:"如何报名"}],["button",{text:"填写报名信息"}],["fold",{label:"查看常见问题"}]
  ]},
  {id:"article-news",name:"简报报道",mini:"lines",tone:"#e1ebec",style:"#346b84",title:"本周简报",kicker:"工作简报",summary:"整理本周进展并列出近期安排。",blocks:[
    ["paragraph",{text:"用一段文字概述本周的主要进展。"}],["heading",{text:"本周重点"}],
    ["columns",{label:"已完成",text:"填写本周已完成的事项。",label2:"进行中",text2:"填写需要继续跟进的事项。"}],
    ["heading",{text:"下周安排"}],["table",{}],["divider",{}]
  ]},
  {id:"article-product",name:"产品上新",mini:"card",tone:"#f1e7db",style:"#84584b",title:"新款正式上线",kicker:"新品资讯",summary:"新品说明、关键特点与了解入口。",blocks:[
    ["image",{ratio:"wide"}],["heading",{text:"它有什么特别之处",variant:"center"}],
    ["list",{}],["card",{label:"上新信息",text:"填写上线日期、规格或价格。",variant:"outline"}],
    ["button",{text:"查看详情"}],["fold",{label:"阅读购买前说明"}]
  ]},
  {id:"article-column",name:"人物专栏",mini:"quote",tone:"#e9e6ef",style:"#5f577b",title:"一位创作者的日常",kicker:"人物专访",summary:"一段关于创作、生活与习惯的对话。",blocks:[
    ["quote",{variant:"editorial",text:"写下一句能代表这次对话的话。"}],["image",{}],
    ["heading",{text:"从日常开始"}],["paragraph",{}],["heading",{text:"创作中的选择"}],["paragraph",{}],
    ["divider",{variant:"short"}]
  ]}
].map(value=>({...value,category:"article"}));

function makeEdition(id) {
  const edition = editions.find(item=>item.id===id);
  if (!edition) throw new Error("找不到整篇模板");
  const project = blank(edition.title);
  Object.assign(project,{kicker:edition.kicker,author:edition.profile ?? "",summary:edition.summary,settings:{...project.settings,theme:edition.style},blocks:edition.blocks.map(([type,values])=>block(type,values))});
  if (id === "article-travel") project.cover = lake;
  return project;
}
const builtin = [{id:"lake",name:"山湖晨雾",src:lake,builtin:true}];
global.WenxuLibrary = {list,editions,categories,themes,builtin,makeEdition,lake};
})(globalThis);
