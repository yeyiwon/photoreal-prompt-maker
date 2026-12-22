// The same colour and edge measurements are used in training and in the local viewer.
// Never label a book from position alone. No pixels or personal examples in the weights.
const Covers = (() => {
  const cols = 24, rows = 15;
  function features({width:w, height:h, data}) {
    if (w < cols * 8 || h < rows * 8 || data?.length !== w*h*4) return [];
    const cells = [];
    for (let row=0; row<rows; row++) for (let col=0; col<cols; col++) {
      const x0=Math.floor(col*w/cols), x1=Math.floor((col+1)*w/cols);
      const y0=Math.floor(row*h/rows), y1=Math.floor((row+1)*h/rows);
      const f = new Float64Array(22);
      const n = (x1-x0-3)*(y1-y0-3);
      for (let y=y0+3; y<y1; y++) for (let x=x0+3; x<x1; x++) {
        const i=4*(y*w+x), r=data[i], g=data[i+1], b=data[i+2];
        const l=(r+2*g+b)/4, s=Math.max(r,g,b)-Math.min(r,g,b);
        f[0]+=l; f[1]+=l*l; f[2]+=s; f[3]+=s*s;
        f[4]+=r-g; f[5]+=g-b; f[6]+=l<55; f[7]+=l>180;
        f[8]+=s>26; f[9]+=s>12 && l<100;
        for (let a=0;a<2;a++) {
          const d=a ? 4*w : 4, j=10+6*a;
          const diff=(Math.abs(r-data[i-d])+Math.abs(g-data[i-d+1])+Math.abs(b-data[i-d+2]))/3;
          f[j]+=diff; f[j+1]+=diff>8; f[j+2]+=diff>25; f[j+3]+=diff>60;
          f[j+4]+=Math.abs(g-data[i-3*d+1]);
          f[j+5]+=Math.abs(g-2*data[i-d+1]+data[i-2*d+1]);
        }
      }
      for(let i=0;i<f.length;i++) f[i]/=n;
      for(const i of [1,3]) f[i]=Math.sqrt(Math.max(0,f[i]-f[i-1]**2));
      cells.push(Array.from(f));
    }
    return cells;
  }

  function scores(pixels, net) {
    return features(pixels).map(v => {
      const units = net.bias.slice();
      for (let i=0;i<v.length;i++) {
        const x=(v[i]-net.mean[i])/net.std[i];
        for(let j=0;j<units.length;j++) units[j]+=x*net.weights[i][j];
      }
      let z=net.offset;
      for(let j=0;j<units.length;j++) z+=Math.tanh(units[j])*net.output[j];
      return 1/(1+Math.exp(-z));
    });
  }

  // Only adjacent high-confidence cells count. Report coarse zones, never an exact mask.
  function zones(values, threshold) {
    const counts = Array(9).fill(0);
    for(let i=0;i<values.length;i++) {
      if (!(values[i]>=threshold)) continue;
      const x=i%cols, y=Math.floor(i/cols);
      if ((x && values[i-1]>=threshold) || (x<cols-1 && values[i+1]>=threshold) ||
          values[i-cols]>=threshold || values[i+cols]>=threshold) counts[Math.floor(y/5)*3+Math.floor(x/8)]++;
    }
    return counts.map((count,id)=>({count,id})).filter(v=>v.count>=2)
      .sort((a,b)=>b.count-a.count).slice(0,2).map(v=>v.id);
  }
  function predict(pixels, net) {
    return zones(scores(pixels,net),net.threshold);
  }
  return { features, scores, zones, predict };
})();
if (typeof module !== 'undefined') module.exports = Covers;
