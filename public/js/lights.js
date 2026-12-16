const garland = document.querySelector("[data-garland]");

if (garland) {
  const colors = ["#f6b93b", "#fbf3e6", "#7fd1a6", "#ffd9a0"];

  function draw() {
    const width = garland.clientWidth || innerWidth;
    const span = width < 700 ? 170 : 260;
    const count = Math.max(2, Math.round(width / span));
    const segment = width / count;
    const sag = width < 700 ? 22 : 30;
    let wire = "";
    let bulbs = "";
    let bulb = 0;

    for (let i = 0; i < count; i++) {
      const left = i * segment;
      const right = left + segment;
      const middle = left + segment / 2;
      wire += `M${left} 8 Q${middle} ${8 + sag * 2} ${right} 8 `;
      const bulbsPerSegment = Math.max(3, Math.round(segment / 48));
      for (let j = 1; j < bulbsPerSegment; j++) {
        const t = j / bulbsPerSegment;
        const x = (1 - t) ** 2 * left + 2 * (1 - t) * t * middle + t * t * right;
        const y = (1 - t) ** 2 * 8 + 2 * (1 - t) * t * (8 + sag * 2) + t * t * 8;
        const color = colors[bulb++ % colors.length];
        const duration = (1.8 + ((bulb * 37) % 13) / 10).toFixed(1);
        const delay = ((bulb * 53) % 20) / 10;
        bulbs += `<g class="b" style="--d:${duration}s;--dl:${delay}s"><rect x="${x - 2.5}" y="${y}" width="5" height="5" rx="1" fill="#3b2a22"/><ellipse cx="${x}" cy="${y + 12}" rx="5" ry="7.5" fill="${color}"/></g>`;
      }
    }
    garland.setAttribute("viewBox", `0 0 ${width} 90`);
    garland.innerHTML = `<path d="${wire}" fill="none" stroke="#3b2a22" stroke-width="2"/>${bulbs}`;
  }

  draw();
  if ("ResizeObserver" in window) new ResizeObserver(draw).observe(garland);
  else addEventListener("resize", draw);
}
