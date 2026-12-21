// 원본 파일을 사용한다. 화면의 확대, 비교 슬라이더, 표시선, 분석용 축소본은 내보내지 않는다.
const Frame = (() => {
  async function png(file) {
    if (file.type === 'image/png') return file;
    const image = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('PNG 변환 실패');
      return blob;
    } finally { image.close(); }
  }
  function copy(file) {
    if (!navigator.clipboard?.write || !window.ClipboardItem) throw Error('복사 미지원');
    // Safari에서도 클릭 이벤트가 끝나기 전에 write를 호출한다.
    return navigator.clipboard.write([new ClipboardItem({ 'image/png': png(file) })]);
  }
  async function download(file) {
    const a = document.createElement('a');
    a.download = file.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_') + '.png';
    a.href = URL.createObjectURL(await png(file));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  return { copy, download };
})();
