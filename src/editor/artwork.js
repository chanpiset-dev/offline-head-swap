'use strict';
window.Artwork = (() => {

  // Built-in character palettes.
  const characters = [
  {
    name:'Aster / rose',skin:'#efbfaa',hair:'#b95b89',coat:'#415a72',bg:'#294c58',eye:'#644d81'
  },
  {
    name:'Cedar / amber',skin:'#cfa07c',hair:'#654232',coat:'#375049',bg:'#55413c',eye:'#45695b'
  },
  {
    name:'Indigo / night',skin:'#d9ad91',hair:'#303b69',coat:'#776c9c',bg:'#303651',eye:'#32465e'
  },
  {
    name:'Juniper / gold',skin:'#b98769',hair:'#d3a44b',coat:'#934e52',bg:'#4a4941',eye:'#735738'
  }
  ];

  // Vector drawing helpers.
  const backdrop = c => '<rect width="320" height="360" fill="'+c.bg+'"/><circle cx="160" cy="140" r="116" fill="#ffffff" opacity=".045"/><path d="M0 320L320 40" stroke="#ffffff" opacity=".06" stroke-width="24"/>';
  const body = c => '<rect x="140" y="205" width="40" height="60" rx="15" fill="'+c.skin+'"/><path d="M38 360 Q40 270 136 248 L160 273 L184 248 Q280 270 282 360Z" fill="'+
  c.coat+'"/><path d="M136 248L160 273L130 296L108 270Z M184 248L160 273L190 296L212 270Z" fill="#aeb9ca"/><path d="M160 273V360" stroke="#ffffff" opacity=".15" stroke-width="2"/><circle cx="171" cy="305" r="4" fill="#c7d1db"/>';
  const head = c => '<path d="M82 144Q58 46 156 48Q260 47 238 148L225 202Q211 232 160 237Q110 232 95 202Z" fill="'+
  c.hair+'"/><ellipse cx="160" cy="149" rx="65" ry="76" fill="'+c.skin+'"/><ellipse cx="95" cy="157" rx="12" ry="18" fill="'+
  c.skin+'"/><ellipse cx="225" cy="157" rx="12" ry="18" fill="'+c.skin+'"/><path d="M88 141Q65 53 155 50Q246 45 235 144L205 112L180 130L151 94L116 130Z" fill="'+
  c.hair+'"/><path d="M108 91Q126 64 150 67M158 65Q181 64 192 97M201 72Q226 87 229 108" stroke="#ffffff" opacity=".22" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M112 143Q126 135 140 142M180 142Q194 135 208 143" stroke="'+
  c.hair+'" stroke-width="4" stroke-linecap="round" fill="none"/><ellipse cx="127" cy="155" rx="15" ry="8" fill="#fff3e6"/><ellipse cx="193" cy="155" rx="15" ry="8" fill="#fff3e6"/><circle cx="127" cy="155" r="5" fill="'+
  c.eye+'"/><circle cx="193" cy="155" r="5" fill="'+c.eye+'"/><path d="M160 158L155 178L164 179" fill="none" stroke="#785446" stroke-width="2.5" stroke-linecap="round"/><path d="M145 196Q160 188 175 196Q160 207 145 196Z" fill="#9b5261"/>';
  const flip = (content, enabled) => enabled ? '<g transform="translate(320 0) scale(-1 1)">'+content+'</g>' : content;
  return {
    characters,backdrop,body,head,flip
  };
})();
