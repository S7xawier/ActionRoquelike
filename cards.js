'use strict';
// Independent artwork is shared by table cards, the shoe viewer and animations.
const suitFiles={'♠':'spades','♥':'hearts','♣':'clubs','♦':'diamonds'};
const pipPositions={
  2:[[50,12],[50,88]],
  3:[[50,12],[50,50],[50,88]],
  4:[[23,12],[77,12],[23,88],[77,88]],
  5:[[23,12],[77,12],[50,50],[23,88],[77,88]],
  6:[[23,12],[77,12],[23,50],[77,50],[23,88],[77,88]],
  7:[[23,12],[77,12],[50,31],[23,50],[77,50],[23,88],[77,88]],
  8:[[23,12],[77,12],[50,31],[23,50],[77,50],[50,69],[23,88],[77,88]],
  9:[[23,12],[77,12],[23,37],[77,37],[50,50],[23,63],[77,63],[23,88],[77,88]],
  10:[[23,12],[77,12],[50,25],[23,37],[77,37],[23,63],[77,63],[50,75],[23,88],[77,88]]
};
function cardFaceMarkup(rank,suit){
  const suitFile=suitFiles[suit];
  if(!suitFile || !/^(?:[2-9]|10|J|Q|K|A)$/.test(rank)) throw new Error('Invalid card');
  const suitImage=`<img class="card-suit" src="assets/cards/suits/${suitFile}.svg" alt="">`;
  const rankImages=Array.from(rank, digit=>`<img src="assets/cards/ranks/${digit}.svg" alt="">`).join('');
  const corner=`<span class="rank-art">${rankImages}</span>${suitImage}`;
  const positions=pipPositions[rank];
  const middle=positions
    ? `<span class="card-pips">${positions.map(([x,y])=>`<span class="card-pip${y>50?' inverted':''}" style="left:${x}%;top:${y}%">${suitImage}</span>`).join('')}</span>`
    : `<span class="card-emblem">${rank==='A'?'':`<span class="face-rank">${rankImages}</span>`}${suitImage}</span>`;
  return `<span class="card-corner">${corner}</span>${middle}<span class="card-corner reverse">${corner}</span>`;
}
if(typeof module!=='undefined') module.exports={cardFaceMarkup,pipPositions};
