'use strict';
const suits=['♠','♥','♣','♦'], ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'], $=id=>document.getElementById(id);
let deck=[], discard=[], hands=[], dealer=[], bankroll=100, chip=10, phase='bet', active=0, sound=true, dealerFingers=0, playerFingers=0, matchOver=false;
let opponent=null, defeated=[], rerolls=0, offers=[], replacementUsed=false, inventory={bandage:0,replace:0,magnifier:0}, selectedItem=null, previewVisible=false;
const opponents=[{id:'beggar',name:'ПОПРОШАЙКА',image:'beggar'},{id:'bare',name:'НЕЗНАКОМЕЦ',image:'bare-hand'},{id:'magician',name:'ФОКУСНИК',image:'magician'},{id:'sharper',name:'ШУЛЕР',image:'sharper'}];
function opponentSprite(person){const art={beggar:'beggar',bare:'dealer',magician:'magician',sharper:'sharper'};return `assets/paint/${art[person.id]}.png?v=38`;}
function encounterSprite(person){return `assets/paint/intro-${person.id}.png?v=38`;}
const sounds={card:'assets/sounds/card_deal_1.ogg',chip:'assets/sounds/chip_place_1.ogg',win:'assets/sounds/chips_win.ogg',loss:'assets/sounds/round_lose.ogg',draw:'assets/sounds/push.ogg',break:'assets/sounds/bust.ogg'};
function play(type){if(!sound)return;const clip=new Audio(sounds[type]);clip.volume=.55;clip.play().catch(()=>{});}
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
function cardCountLabel(count){
  const lastTwo=count%100,last=count%10;
  const word=lastTwo>=11&&lastTwo<=14?'карт':last===1?'карта':last>=2&&last<=4?'карты':'карт';
  return `${count} ${word}`;
}
let lastDraw = null;
function shuffle(d){for(let i=d.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[d[i],d[j]]=[d[j],d[i]];}return d;}
function freshDeck(){return shuffle(suits.flatMap(suit=>ranks.map(rank=>({suit,rank}))));}
function ensureCards(){if(!deck.length&&discard.length){deck=shuffle(discard);discard=[];clearPeek();$('deck-count').textContent=deck.length;$('discard-count').textContent=discard.length;}return deck.length>0;}
function score(hand){let sum=0,aces=0;for(const c of hand){if(c.rank==='A'){sum+=11;aces++;}else sum+=['J','Q','K'].includes(c.rank)?10:Number(c.rank);}while(sum>21&&aces){sum-=10;aces--;}return sum;}
function natural(cards){return cards.length===2&&score(cards)===21;}
function cardElement(c,hidden=false){
  const el=document.createElement('div');el.className='card'+(hidden?' back':'')+(!hidden&&['♥','♦'].includes(c.suit)?' red':'');
  if(hidden){el.setAttribute('aria-label','Закрытая карта');}
  else{el.innerHTML=cardFaceMarkup(c.rank,c.suit);el.setAttribute('aria-label',`${c.rank} ${c.suit}`);}
  if(c===lastDraw)el.classList.add('arriving');return el;
}
function syncCards(container, cards, hideSecond=false){
  container.classList.toggle('crowded',cards.length>4);
  while(container.children.length>cards.length) container.lastElementChild.remove();
  cards.forEach((card,i)=>{
    const hidden=hideSecond && i===1;
    const existing=container.children[i];
    if(!existing || existing.cardData!==card || existing.isHidden!==hidden){
      const node=cardElement(card,hidden); node.cardData=card; node.isHidden=hidden;
      if(existing) container.replaceChild(node,existing); else container.append(node);
    }
  });
}
function setupSpots(){
  $('spots').replaceChildren(...hands.map((_,i)=>{
    const spot=document.createElement('div');spot.className='spot';
    const cards=document.createElement('div');cards.className='hand';
    const total=document.createElement('div');total.className='score';
    const betArea=document.createElement('div');betArea.className='bet-area';
    const wager=document.createElement('button');wager.className='wager';wager.addEventListener('click',()=>bet(i));
    const amount=document.createElement('span');amount.className='bet-amount';
    betArea.append(wager,amount);spot.append(cards,total,betArea);return spot;
  }));
}
function collectCards(){discard.push(...dealer,...hands.flatMap(h=>h.cards));dealer=[];for(const h of hands)h.cards=[];}
function newBets(){
  clearPeek();collectCards();
  if(!deck.length&&!discard.length) deck=freshDeck();
  else if(deck.length<13){deck=shuffle([...deck,...discard]);discard=[];}
  hands=[{bet:0,chips:[],cards:[],result:''}];
  phase='bet';active=0;replacementUsed=false;lastDraw=null;setupSpots();render();
}
function bet(index){if(phase!=='bet'||!hands[index]||bankroll<chip)return;hands[index].bet+=chip;hands[index].chips.push(chip);bankroll-=chip;play('chip');render();}
async function settle(){
  phase='settling'; render(); await wait(350);
  const d=score(dealer), dealerBlackjack=natural(dealer);
  for(const hand of hands.filter(h=>h.bet)){
    const p=score(hand.cards), bj=natural(hand.cards);
    if(p>21) hand.result='−';
    else if(bj&&!dealerBlackjack){bankroll+=hand.bet*2.5;hand.result='✦';}
    else if(dealerBlackjack&&!bj) hand.result='−';
    else if((bj&&dealerBlackjack)||p===d){bankroll+=hand.bet;hand.result='=';}
    else if(d>21||p>d){bankroll+=hand.bet*2;hand.result='✦';}
    else hand.result='−';
    if(hand.result==='✦') dealerFingers=Math.min(5,dealerFingers+1);
    if(hand.result==='−') playerFingers=Math.min(5,playerFingers+1);
    play(hand.result==='✦'?'win':hand.result==='−'?'loss':'draw');
    render();
    if(hand.result!=='=') setTimeout(()=>play('break'),230);
    await wait(1000);
  }
  matchOver=dealerFingers===5||playerFingers===5;
  rerolls=0;phase='result';render();
}
function dealerValue(cards, candidateHands, remaining){
  if(natural(cards)) return candidateHands.filter(h=>h.bet).reduce((sum,h)=>sum+(score(h.cards)>21? h.bet : natural(h.cards)?0:h.bet),0);
  const choice=dealerDecision(cards,candidateHands,remaining);
  return Math.max(choice.standValue,choice.hitValue);
}
function chooseMagicianSwap(){
  const options=hands.map((h,i)=>h.bet&&h.cards.length&&score(h.cards)<=21?i:-1).filter(i=>i>=0);
  if(!options.length||dealer.length<2)return null;
  let best=options[0],bestValue=-Infinity;
  for(const i of options){
    const simulated=hands.map(h=>({...h,cards:[...h.cards]})), dealerCopy=[...dealer];
    const last=simulated[i].cards.length-1;
    [dealerCopy[1],simulated[i].cards[last]]=[simulated[i].cards[last],dealerCopy[1]];
    const value=dealerValue(dealerCopy,simulated,deck);
    if(value>bestValue){bestValue=value;best=i;}
  }
  return best;
}
async function flyCard(card, from, to){
  const start=from.getBoundingClientRect(), end=to.getBoundingClientRect();
  const flying=cardElement(card);flying.classList.remove('arriving');flying.classList.add('flying-card');
  Object.assign(flying.style,{left:`${start.left}px`,top:`${start.top}px`,width:`${end.width}px`,height:`${end.height}px`});
  document.body.append(flying);
  // Force a layout before starting the motion so both directions animate reliably.
  void flying.offsetWidth;
  flying.style.transform=`translate(${end.left-start.left}px,${end.top-start.top}px)`;
  await wait(600);flying.remove();
}
async function dealToDealer(card){
  dealer.push(card);lastDraw=null;render();
  const target=$('dealer-hand').lastElementChild;target.style.visibility='hidden';
  play('card');await flyCard(card,$('deck'),target);target.style.visibility='';
}
async function drawForDealer(){
  clearPeek();if(!ensureCards())return;let card=deck.pop();
  await dealToDealer(card);
  if(opponent?.id==='sharper'&&!replacementUsed&&ensureCards()){
    const keep=dealerValue(dealer,hands,deck), previous=dealer.slice(0,-1);
    const counts=new Map();for(const c of deck){const key=['J','Q','K'].includes(c.rank)?'10':c.rank;counts.set(key,(counts.get(key)||0)+1);}
    let alternative=0;
    for(const [rank,count] of counts)alternative+=count/deck.length*dealerValue([...previous,{rank}],hands,deck);
    if(alternative>keep+1e-9){
      replacementUsed=true;
      $('opponent-action').textContent='ШУЛЕР МЕНЯЕТ КАРТУ';
      await wait(700);
      const old=$('dealer-hand').lastElementChild;
      // The old card leaves the hand visibly before it is added to the discard.
      old.style.visibility='hidden';play('card');await flyCard(card,old,$('discard-target'));
      dealer.pop();discard.push(card);render();
      await wait(350);
      card=deck.pop();await dealToDealer(card);
      await wait(700);
    }
  }
}

async function finishPlayers(){
  phase='transition';render();
  if(!deck.length)ensureCards();
  if(opponent?.id==='magician'){
    const i=chooseMagicianSwap();
    if(i!==null){$('opponent-action').textContent='ФОКУСНИК · ОБМЕН';const hand=hands[i],j=hand.cards.length-1;[dealer[1],hand.cards[j]]=[hand.cards[j],dealer[1]];lastDraw=hand.cards[j];play('card');render();await wait(700);}
  }
  phase='dealer';render();await wait(400);
  if(!natural(dealer)&&hands.some(h=>h.bet&&score(h.cards)<=21)){
    while(ensureCards()&&dealerDecision(dealer,hands,deck).hit){await drawForDealer();await wait(420);}
  }
  lastDraw=null;settle();
}
async function advance(){let next=active+1;while(next<hands.length&&(!hands[next].bet||score(hands[next].cards)>=21))next++;if(next<hands.length){active=next;phase='playing';render();}else finishPlayers();}
async function deal(){if(phase==='bet'&&bankroll<1&&!hands.some(h=>h.bet)){resetRun();openOpponentPicker();return;}if(phase==='result'){if(matchOver){if(dealerFingers===5&&playerFingers<5){defeated.push(opponent.id);if(defeated.length===opponents.length){resetRun();openOpponentPicker();return;}dealerFingers=0;matchOver=false;newBets();openOpponentPicker();return;}resetRun();openOpponentPicker();return;}newBets();return;}if(phase!=='bet'||!hands.some(h=>h.bet))return;phase='dealing';dealer=[];$('opponent-action').textContent='';clearPeek();render();
  for(let round=0;round<2;round++){
    for(const hand of hands.filter(h=>h.bet)){if(!ensureCards())return;lastDraw=deck.pop();hand.cards.push(lastDraw);play('card');render();await wait(320);}
    if(!ensureCards())return;lastDraw=deck.pop();dealer.push(lastDraw);play('card');render();await wait(320);
  }
  lastDraw=null;phase='playing';if(natural(dealer)&&opponent?.id!=='magician'){settle();return;}
  active=hands.findIndex(h=>h.bet&&score(h.cards)<21);if(active<0){finishPlayers();return;}render();
}
function render(){
  renderGlove('dealer-glove',dealerFingers);renderGlove('player-glove',playerFingers);
  $('match-result').textContent=matchOver?(dealerFingers===5&&playerFingers===5?'=':dealerFingers===5?'✦':'×'):'';
  $('match-result').setAttribute('aria-label',matchOver?(dealerFingers===5&&playerFingers===5?'Ничья':dealerFingers===5?'Победа':'Поражение'):'');
  $('bank').textContent=`◈ ${Number(bankroll.toFixed(1))}`;
  $('bank').setAttribute('aria-label',`Баланс: ${Number(bankroll.toFixed(1))} фишек`);
  $('deck-count').textContent=deck.length;
  $('discard-count').textContent=discard.length;
  $('discard').setAttribute('aria-label',`Сброс: ${cardCountLabel(discard.length)}`);

  renderShop();
  const hideHole = phase==='playing'||phase==='dealing'||phase==='transition';
  syncCards($('dealer-hand'),dealer,hideHole);
  $('dealer-score').textContent=dealer.length?(hideHole?score([dealer[0]]):score(dealer)):'';
  hands.forEach((h,i)=>{
    const spot=$('spots').children[i];
    spot.classList.toggle('active',(phase==='playing'||phase==='transition')&&i===active);
    syncCards(spot.children[0],h.cards);
    spot.children[1].textContent=h.cards.length?`${score(h.cards)}${h.result ? ' · '+h.result : ''}`:'';
    spot.children[1].setAttribute('aria-label',h.cards.length ? `${score(h.cards)}${h.result ? ', '+(h.result==='✦'?'победа':h.result==='−'?'поражение':'ничья') : ''}` : '');
    spot.children[1].className='score '+(h.result==='✦'?'won':h.result==='−'?'lost':h.result==='='?'draw':'');
    const area=spot.children[2], wager=area.children[0];
    wager.classList.toggle('has-chips',h.bet>0);
    wager.replaceChildren(...(h.bet ? h.chips.slice(-4).map(value=>{const stackChip=document.createElement('span');stackChip.className=`stack-chip chip-${value}`;return stackChip;}) : [document.createTextNode('+')]));
    area.children[1].textContent=h.bet ? `◈ ${Number(h.bet.toFixed(1))}` : '';
    wager.setAttribute('aria-label',`Спот для ставки, ставка ${h.bet}`);wager.title=wager.getAttribute('aria-label');wager.disabled=phase!=='bet';
  });
  lastDraw=null;
  $('selected-chip').textContent=chip;
  $('selected-chip').className=`chip chip-${chip}`;
  $('selected-chip').setAttribute('aria-label',`Выбран номинал ${chip}`);
  document.querySelectorAll('#chip-options .chip').forEach(button=>button.classList.toggle('selected',Number(button.dataset.value)===chip));
  renderInventory();
  $('chips').hidden=phase!=='bet';$('clear').hidden=phase!=='bet';$('deal').hidden=phase!=='bet'&&phase!=='result';const dealLabel=phase==='result'?(matchOver&&!(dealerFingers===5&&playerFingers<5)?'Новая игра':'Дальше'):(bankroll<1&&!hands.some(h=>h.bet)?'Новая игра':'Раздать');$('deal-label').textContent=dealLabel.toUpperCase();$('deal').setAttribute('aria-label',dealLabel);$('deal').title=dealLabel;$('deal').disabled=phase==='bet'&&!hands.some(h=>h.bet)&&bankroll>=1;
  $('hit').hidden=phase!=='playing';$('hit').disabled=phase==='playing'&&!deck.length&&!discard.length;$('stand').hidden=phase!=='playing';
  const hints={bet:hands.some(h=>h.bet)?'СТАВКИ СДЕЛАНЫ':bankroll<1?'ФИШКИ ЗАКОНЧИЛИСЬ':'ВЫБЕРИ ФИШКУ И СДЕЛАЙ СТАВКУ',dealing:'ДИЛЕР РАЗДАЁТ КАРТЫ',playing:'ЕЩЁ КАРТУ ИЛИ ХВАТИТ?',transition:'КАРТЫ НА СТОЛЕ',dealer:'ХОД ДИЛЕРА',settling:'ПОДВОДИМ ИТОГИ',result:matchOver?'МАТЧ ЗАВЕРШЁН':'РАЗДАЧА ЗАВЕРШЕНА'};
  $('phase-hint').textContent=hints[phase]||'';
}
function renderGlove(id,broken){
  const glove=$(id), previous=Number(glove.dataset.broken);
  const version=id==='dealer-glove'?`${opponent?.id||'none'}:${broken}`:String(broken);
  if(glove.dataset.version===version)return;
  glove.dataset.version=version;glove.dataset.broken=broken;
  glove.setAttribute('aria-label',`${id==='dealer-glove'?'Дилер':'Игрок'}: сломано пальцев ${broken} из 5`);
  const image=document.createElement('img');image.src=id==='dealer-glove'&&opponent?opponentSprite(opponent):`assets/paint/${id==='dealer-glove'?'dealer.png?v=31':'player.png?v=32'}`;image.alt='';
  const mirror=image.cloneNode();glove.replaceChildren(image,mirror);
  if(id==='dealer-glove'&&opponent){
    const indicator=document.createElement('span');indicator.className='opponent-name';
    indicator.textContent=opponent.name;glove.append(indicator);
  }
  if(broken>previous && Number.isFinite(previous)){
    glove.classList.remove('injured');void glove.offsetWidth;glove.classList.add('injured');
  }
}
const shopCatalog=[
  {id:'bandage',name:'ВПРАВИТЬ ПАЛЕЦ',description:'Восстановить один палец',price:15},
  {id:'replace',name:'ЗАМЕНА',description:'Последнюю карту активного спота отправить в сброс и взять новую',price:12},
  {id:'magnifier',name:'ЛУПА',description:'Показать следующую карту башмака',price:8}
];
function rerollBase(){return 3+defeated.length*2;}
function makeOffers(){offers=shuffle([...shopCatalog]).map(item=>({...item,sold:false}));}
function clearPeek(){previewVisible=false;$('next-card-preview').hidden=true;$('next-card-preview').replaceChildren();}
function renderShop(){
  const allowed=phase==='bet';
  $('shop-items').replaceChildren(...offers.map(item=>{
    const button=document.createElement('button');button.className='shop-item';
    button.disabled=!allowed||item.sold||bankroll<item.price;
    const images={bandage:'heal',replace:'replace',magnifier:'magnifier'};
    button.innerHTML=`<img src="assets/items/${images[item.id]}.png" alt=""><span class="item-copy"><strong>${item.name}</strong><small>${item.description}</small></span><span class="item-price">${item.sold?'ПРОДАНО':`◈ ${item.price}`}</span>`;
    button.title=`${item.name}: ${item.description}`;button.setAttribute('aria-label',`${item.name}: ${item.description}, ${item.price} фишек`);
    button.addEventListener('click',()=>{
      if(button.disabled)return;bankroll-=item.price;item.sold=true;
      inventory[item.id]++;selectedItem=item.id;
      play('chip');render();
    });return button;
  }));
  $('shop-reroll').textContent=`ОБНОВИТЬ  ·  ◈ ${rerollBase()+rerolls*2}`;
  $('shop-reroll').disabled=bankroll<rerollBase()+rerolls*2;
}
$('shop-reroll').addEventListener('click',()=>{const cost=rerollBase()+rerolls*2;if(bankroll<cost)return;bankroll-=cost;rerolls++;makeOffers();play('chip');render();});
function resetRun(){
  deck=[];discard=[];hands=[];dealer=[];bankroll=100;playerFingers=0;dealerFingers=0;
  matchOver=false;opponent=null;defeated=[];rerolls=0;inventory={bandage:0,replace:0,magnifier:0};selectedItem=null;clearPeek();makeOffers();newBets();
}
let encounterSequence=0, pendingOpponent=null;
function finishEncounter(sequence){
  if(sequence!==encounterSequence||!pendingOpponent)return;
  const chosen=pendingOpponent;pendingOpponent=null;encounterSequence++;
  opponent=chosen;
  const picker=$('opponent-picker');if(picker.open)picker.close();
  $('dealer-glove').dataset.version='';render();
}
async function openOpponentPicker(){
  const picker=$('opponent-picker');if(picker.open)return;
  const available=opponents.filter(o=>!defeated.includes(o.id));if(!available.length)return;
  const sequence=++encounterSequence;
  pendingOpponent=available[Math.random()*available.length|0];
  const chosen=pendingOpponent;
  picker.dataset.state='mystery';
  $('encounter-heading').textContent='КТО ЭТО?';$('encounter-name').textContent='';
  $('encounter-announcement').textContent='Появляется силуэт соперника.';
  $('encounter-opponent').src=encounterSprite(chosen);
  picker.showModal();
  const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  await wait(reduceMotion?450:1600);
  if(sequence!==encounterSequence)return;
  picker.dataset.state='revealed';
  $('encounter-heading').textContent='НОВАЯ ВСТРЕЧА';
  $('encounter-name').textContent=chosen.name;
  $('encounter-announcement').textContent=`Твой соперник: ${chosen.name}.`;
  await wait(reduceMotion?900:1900);
  finishEncounter(sequence);
}
$('opponent-picker').addEventListener('cancel',event=>{event.preventDefault();finishEncounter(encounterSequence);});
$('encounter-skip').addEventListener('click',()=>finishEncounter(encounterSequence));
$('shop-toggle').addEventListener('click',()=>{const open=$('shop').classList.toggle('open');$('shop-toggle').setAttribute('aria-expanded',String(open));$('shop-toggle').setAttribute('aria-label',open?'Закрыть магазин':'Открыть магазин');});
const chipOptions=$('chip-options');
[1,5,10,25].forEach(value=>{const button=document.createElement('button');button.className=`chip chip-${value}`;button.textContent=value;button.dataset.value=value;button.setAttribute('aria-label',`Номинал ${value}`);button.addEventListener('click',()=>{chip=value;play('chip');button.blur();$('chips').classList.remove('open');$('selected-chip').setAttribute('aria-expanded','false');render();});chipOptions.append(button);});
$('selected-chip').addEventListener('click',()=>{const open=$('chips').classList.toggle('open');$('selected-chip').setAttribute('aria-expanded',String(open));});
chipOptions.addEventListener('wheel',event=>{if(Math.abs(event.deltaY)>Math.abs(event.deltaX)){event.preventDefault();chipOptions.scrollLeft+=event.deltaY;}},{passive:false});
document.addEventListener('pointerdown',event=>{if(!$('chips').contains(event.target)){$('chips').classList.remove('open');$('selected-chip').setAttribute('aria-expanded','false');}});
$('deal').addEventListener('click',deal);
$('clear').addEventListener('click',()=>{if(phase!=='bet')return;for(const h of hands){bankroll+=h.bet;h.bet=0;h.chips=[];}play('chip');render();});
$('hit').addEventListener('click',async()=>{if(phase!=='playing'||!ensureCards())return;lastDraw=deck.pop();clearPeek();hands[active].cards.push(lastDraw);play('card');phase='transition';render();await wait(340);if(score(hands[active].cards)>=21)advance();else{phase='playing';render();}});
const itemImages={bandage:'heal',replace:'replace',magnifier:'magnifier'};
function itemAvailable(id){
  if(!inventory[id])return false;
  if(id==='bandage')return ['bet','playing'].includes(phase)&&playerFingers>0;
  if(id==='magnifier')return ['bet','playing'].includes(phase)&&(deck.length>0||discard.length>0)&&!previewVisible;
  return phase==='playing'&&(deck.length>0||discard.length>0)&&!!hands[active]?.cards.length;
}
function renderInventory(){
  const ids=Object.keys(inventory).filter(id=>inventory[id]>0);
  if(!selectedItem||!inventory[selectedItem])selectedItem=ids[0]||null;
  $('inventory-active').innerHTML=selectedItem?`<img src="assets/items/${itemImages[selectedItem]}.png" alt="">`:'◇';
  $('inventory-count').textContent=selectedItem?inventory[selectedItem]:'';
  $('inventory-selected').title=selectedItem?shopCatalog.find(i=>i.id===selectedItem).name:'Инвентарь';
  $('inventory-options').replaceChildren(...ids.map(id=>{
    const info=shopCatalog.find(i=>i.id===id),button=document.createElement('button');
    button.className='inventory-option'+(selectedItem===id?' selected':'');button.disabled=!itemAvailable(id);
    button.title=`${info.name}: ${info.description}`;button.setAttribute('aria-label',`${info.name}, осталось ${inventory[id]}`);
    button.innerHTML=`<img src="assets/items/${itemImages[id]}.png" alt=""><small>${inventory[id]}</small>`;
    button.addEventListener('click',()=>{selectedItem=id;button.blur();$('inventory').classList.remove('open');$('inventory-selected').setAttribute('aria-expanded','false');useItem(id);});return button;
  }));
}
async function useItem(id){
  if(!itemAvailable(id))return;
  if(id==='bandage'){inventory.bandage--;playerFingers--;play('chip');render();return;}
  if(!ensureCards())return;
  if(id==='magnifier'){
    inventory.magnifier--;previewVisible=true;const card=cardElement(deck[deck.length-1]);card.classList.remove('arriving');
    $('next-card-preview').replaceChildren(card);$('next-card-preview').hidden=false;play('chip');render();return;
  }
  inventory.replace--;phase='transition';discard.push(hands[active].cards.pop());clearPeek();render();play('card');await wait(300);
  lastDraw=deck.pop();hands[active].cards.push(lastDraw);play('card');render();await wait(350);
  if(score(hands[active].cards)>=21)advance();else{phase='playing';render();}
}
$('inventory-selected').addEventListener('click',()=>{const open=$('inventory').classList.toggle('open');$('inventory-selected').setAttribute('aria-expanded',String(open));});
$('inventory-options').addEventListener('wheel',event=>{if(Math.abs(event.deltaY)>Math.abs(event.deltaX)){event.preventDefault();$('inventory-options').scrollLeft+=event.deltaY;}},{passive:false});
document.addEventListener('pointerdown',event=>{if(!$('inventory').contains(event.target)){$('inventory').classList.remove('open');$('inventory-selected').setAttribute('aria-expanded','false');}});
$('stand').addEventListener('click',()=>{if(phase==='playing'){play('chip');advance();}});
$('sound').addEventListener('click',()=>{sound=!sound;$('sound').textContent=sound?'♪':'♩';$('sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');$('menu-sound').textContent=sound?'♪':'♩';$('menu-sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');if(sound)play('chip');});
function openCards(cards,title){
  $('deck-title').textContent=title;$('deck-view').setAttribute('aria-label',title);$('deck-summary').textContent=cardCountLabel(cards.length);
  $('show-deck').setAttribute('aria-pressed',String(title==='КОЛОДА'));
  $('discard').setAttribute('aria-pressed',String(title==='СБРОС'));
  const entries=suits.flatMap(suit=>ranks.map(rank=>{
    const count=cards.filter(card=>card.suit===suit&&card.rank===rank).length;
    const item=document.createElement('div');item.className='deck-entry'+(count===0?' exhausted':'');
    item.setAttribute('aria-label',`${rank} ${suit}: ${count}`);
    const face=cardElement({rank,suit});face.removeAttribute('aria-label');
    const quantity=document.createElement('span');quantity.className='deck-quantity';quantity.textContent=`×${count}`;
    item.append(face,quantity);return item;
  }));
  $('deck-cards').replaceChildren(...entries);if(!$('deck-view').open)$('deck-view').showModal();
}
$('deck').addEventListener('click',()=>openCards(deck,'КОЛОДА'));
$('show-deck').addEventListener('click',()=>openCards(deck,'КОЛОДА'));
$('discard').addEventListener('click',()=>openCards(discard,'СБРОС'));
$('close-deck').addEventListener('click',()=>$('deck-view').close());$('deck-view').addEventListener('click',e=>{if(e.target===$('deck-view'))$('deck-view').close();});
makeOffers();newBets();
$('menu-play').addEventListener('click',()=>{
  $('menu').hidden=true;document.querySelector('.game').hidden=false;$('shop').hidden=false;
  $('menu-play-label').textContent='ПРОДОЛЖИТЬ';$('menu-play').setAttribute('aria-label','Продолжить');$('menu-play').title='Продолжить';if(!opponent)openOpponentPicker();
});
$('menu-back').addEventListener('click',()=>{
  document.querySelector('.game').hidden=true;$('menu').hidden=false;$('shop').hidden=true;
});
$('menu-sound').addEventListener('click',()=>{
  $('sound').click();
  $('menu-sound').textContent=sound?'♪':'♩';
  $('menu-sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');
});
