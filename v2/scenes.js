// 비교에 쓰는 장면. objects와 fixed의 개수는 원본을 확대해 센 것이고, 겹쳐서 셀 수 없는 것은 적지 않았다.
module.exports = {
  S1: {
    ko: '라운지', file: 'S1-lounge', w: 2880, h: 1442, from: '실제 SketchUp 화면',
    check: ['기둥 3개', '전경 소파 4개와 낮은 원형 탁자 1개', '남색 수납장 1개와 양쪽의 흰 의자, 작은 원형 탁자', '왼쪽 유리벽과 유리 출입구의 창틀 분할', '위쪽 흰 띠 아래 모서리와 오른쪽 위 회색 경사면', '뒤쪽 빈 천장 부위에 조명이나 천장 면이 생기지 않음', '검은 바닥과 회색 바닥의 경계', '서가의 흰색과 회색, 남색 패널'],
    scene: {
      fixed: ['the tall glazed wall and the dark-framed glass entrance on the left, with the same mullion divisions', 'three slim black columns', 'the deep white band overhead, its lower edge, and the grey sloping plane at the upper right', 'the boundary between the near-black floor in front and the grey floor beyond'],
      joints: 'the black mullions and the shelf dividers',
      opening: 'the existing glazed wall on the left',
      blank: 'the pale area between the white band overhead and the tops of the far walls, and the view beyond the glass',
      objects: ['four white sofas form a square around one low round table in the foreground, the nearest seen from behind', 'one navy cabinet with three doors stands behind the far sofa, with one white armchair and one small round table on each side of it', 'two large trees flank the sofa group', 'a reading table with pale wood chairs and a second navy cabinet are cut by the right edge', 'the tops of the round tables are clear'],
      colours: 'Shelving stays white and grey, with navy panels only where Image 1 has them; sofas stay white; cabinets stay navy',
    },
  },
  S2: {
    ko: '위에서 본 전체', file: 'S2-aerial', w: 1920, h: 1080, from: '.skp를 제작기 뷰어로 캡처',
    check: ['기둥 6개', '가운데 낮은 서가 좌우 6줄씩', '긴 열람 테이블 12개', '앞쪽 의자 4개짜리 원형 테이블 4개', '왼쪽 앞 높은 유리 입구와 매달린 나무 큐브 묶음', '뒤쪽 양 모서리의 작은 방', '오른쪽 높은 서가의 흰색과 남색 교차', '천장이 덮이지 않음'],
    scene: {
      fixed: ['the outer walls and the small rooms at the rear left and rear right, cut open at the top', 'six slim black columns in the main hall', 'the raised dark-framed glass entrance block at the front left', 'the near-black floor strip beside the entrance block'],
      joints: 'the window mullions and the shelf dividers',
      blank: 'everything around the building',
      objects: ['the two central blocks have six low shelf rows each', 'twelve long reading tables stand between them, four in each of three rows, every one made of two tabletops', 'four round tables with four chairs each stand along the front', 'one hanging cluster of small wooden cubes is inside the entrance block'],
      colours: 'Low shelving stays white with black frames; tall shelving on the right alternates white and navy; table and chair tops stay pale wood',
    },
  },
  S3: {
    ko: '천장과 좌석', file: 'S3-ceiling', w: 1920, h: 1080, from: '.skp를 제작기 뷰어로 캡처',
    check: ['천장 격자의 간격과 방향', '오른쪽 위 낮은 천장 면과 그 모서리', '격자 안 밝은 직사각형 패널의 자리와 개수', '기둥 5개', '오른쪽 창의 검은 창틀 분할', '왼쪽 아래 소파 3개와 원형 탁자 1개', '나무 상판 남색 수납장과 오른쪽 끝 카운터', '왼쪽 높은 테이블과 스툴, 오른쪽 낮은 테이블과 의자', '검은 바닥 구역의 경계'],
    scene: {
      fixed: ['a flat ceiling divided into a regular grid, the flush lighter rectangular panels within it, and a plain lower ceiling plane at the upper right', 'five black columns', 'the window openings on the right wall with black mullions', 'the boundary between the pale floor and the near-black floor at the lower right'],
      joints: 'the dark lines of the ceiling grid',
      blank: 'the view beyond the windows',
      objects: ['three pale sofas are at the lower left, with one round table between the two farther ones', 'one low navy cabinet with a wood top runs toward the camera at the lower right, and a second navy counter is cut by the right edge', 'one potted tree stands beside the nearest column and another at the right edge', 'a high table with backless stools is on the left of the aisle and a lower table with backed chairs is on the right'],
      colours: 'Shelving stays white with navy sections on the far walls; sofas stay pale grey',
      opening: 'the existing windows on the right wall',
    },
  },
};
