'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {cardFaceMarkup,pipPositions}=require('../cards');
for(const rank of ['2','3','4','5','6','7','8','9','10','J','Q','K','A']){
  for(const suit of ['♠','♥','♣','♦']){
    const markup=cardFaceMarkup(rank,suit);
    assert.equal((markup.match(/class="card-corner/g)||[]).length,2);
    assert.equal((markup.match(/class="card-pip(?: |")/g)||[]).length,pipPositions[rank]?.length||0);
    for(const [,src] of markup.matchAll(/src="([^"]+)"/g)) assert.ok(fs.existsSync(src),src);
  }
}
assert.throws(()=>cardFaceMarkup('11','♠'));
assert.throws(()=>cardFaceMarkup('A','?'));
for(const asset of ['assets/cards/front.svg','assets/cards/back.svg']) assert.ok(fs.existsSync(asset));
console.log('Карты: все 52 комбинации и ресурсы проверены');
