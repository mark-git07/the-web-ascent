export const profile={
  name:'Your Name', role:'Creative developer', email:'',
  about:'A place for the work, ideas, and interests that make a creative journey your own. This portfolio concept is ready for your story.',
  aboutTitle:'The person behind the pixels.',
  aboutDetail:'Good work starts with a good question. This trail is a place for the projects you care about, the things you are learning, and the perspective you bring to the world.',
  focus:['Thoughtful interfaces','Useful ideas','A curious approach'],
  contactTitle:'The next chapter starts here.',
  contactIntro:'Have an idea you would love to bring to life? A new collaboration, a useful tool, or something wonderfully unexpected?',
  contactUnavailable:'Contact details haven’t been added to this portfolio concept yet.',
  interests:['Getting outside','Making useful things','Following a good question'],
};
export const contactHref = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)
  ? `mailto:${encodeURIComponent(profile.email).replace('%40', '@')}`
  : null;
export const chapters=[
  {id:'camp',label:'Base camp',progress:0,kicker:'A LITTLE CODE. A LITTLE CURIOSITY.',title:'Take the scenic route.',body:'Good work has a story behind it. Follow the trail through a world of ideas, thoughtful projects, and fresh perspectives.',action:'Start exploring'},
  {id:'about',label:'The story',progress:.23,kicker:'THE PERSON BEHIND THE PIXELS',title:'Curiosity is a good compass.',body:'Every project starts with a question. This is a place to share the experiences, interests, and ideas that shape your work.',action:'More about me'},
  {id:'work',label:'The work',progress:.48,kicker:'IDEAS, BROUGHT TO LIFE',title:'Built with a little intention.',body:'Useful tools. Thoughtful interfaces. Small details that make a difference. Stop by the workbench and take a closer look.',action:'Explore the projects'},
  {id:'beyond',label:'Beyond work',progress:.73,kicker:'A DIFFERENT POINT OF VIEW',title:'Leave room for the unexpected.',body:'Step away from the screen, find a new perspective, and bring a little of the outside back into what you make.',action:'Off the beaten path'},
  {id:'contact',label:'The next chapter',progress:1,kicker:'THE BEST VIEWS ARE SHARED',title:'Let’s make something worth the climb.',body:'A good idea, a new collaboration, or a simple hello. Every next adventure starts with a conversation.',action:'Let’s connect'},
];
export const projects=[
  {id:'orbit',name:'Orbit',tag:'FRONTEND · DATA',color:'#668b83',description:'An analytics dashboard concept that turns complex data into a clear, approachable overview.',detail:'A focused interface built around the questions a person wants to answer. Readable charts, considered spacing, and clear information hierarchy make room for the important details.',stack:['JavaScript','Responsive interfaces','Data visualization'],url:'',sample:true},
  {id:'forma',name:'Forma',tag:'FULL STACK · PRODUCT',color:'#b37958',description:'A workspace concept that gives projects, people, and promising ideas a little more room to move.',detail:'An exploration of useful structure without unnecessary friction: clear tasks, visible progress, and a workspace that adapts to the way a team thinks.',stack:['Web interfaces','API design','Databases'],url:'',sample:true},
  {id:'atlas',name:'Atlas',tag:'FRONTEND · EXPLORATION',color:'#829449',description:'A map-inspired discovery concept for finding your next somewhere.',detail:'Visual exploration meets a practical, accessible list. Thoughtful selection states and an adaptable layout help people find a place that speaks to them.',stack:['Interaction design','CSS','JavaScript'],url:'',sample:true},
];
