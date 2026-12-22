const test = require('node:test');
const assert = require('node:assert/strict');
const Covers = require('../smart/covers.js');
const net = require('../smart/cover-net.js');
const Review = require('../smart/review.js');

test('표지 분류기는 작은 이미지와 무늬 없는 밝은 면에 위치를 제안하지 않는다', () => {
  for (const [width,height] of [[64,64],[640,360],[360,640]]) {
    const data = new Uint8ClampedArray(width*height*4).fill(245);
    assert.deepEqual(Covers.predict({width,height,data},net), []);
  }
  assert.equal(net.weights.length,22);
  assert.equal(net.bias.length,16);
  assert.ok(net.weights.every(row=>row.length===16 && row.every(Number.isFinite)));
});

test('서로 떨어진 후보와 행 경계는 무시하고 인접한 두 칸 이상만 채택한다', () => {
  const v = Array(360).fill(0);
  for(const i of [0,23,24*7-1,24*7,359]) v[i]=.99;
  assert.deepEqual(Covers.zones(v,net.threshold),[]);
  v[22]=.99;
  assert.deepEqual(Covers.zones(v,net.threshold),[2]);
  v[358]=.99;v[357]=.99;
  assert.deepEqual(Covers.zones(v,net.threshold),[8,2]);
});

test('책 관찰이 일치하는 기본 사진에만 제한적으로 표지 확인 위치를 안내한다', () => {
  const en = (text, sure=true, from='image', lang='en', plain=true) =>
    Review.compile('','chatgpt',lang,{fov:46},'the whole picture',
      {plain,evidence:[{text,sure,from,where:'right'}],coverZones:[5,2]});
  assert.match(en('books'),/middle right and upper right/);
  assert.match(en('books',true,'image','ko'),/오른쪽 중간, 오른쪽 위/);
  for(const args of [['shelves'],['empty bookshelves'],['no books'],['books',false],
      ['books',true,'label'],['books',true,'image','en',false]]) {
    assert.doesNotMatch(en(...args), /Double-check any existing print/);
  }
});
