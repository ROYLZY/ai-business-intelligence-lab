function getPalette() {
  const dark = document.documentElement.dataset.theme === 'dark';
  return dark
    ? {
        grid: 'rgba(255, 255, 255, 0.1)',
        axis: 'rgba(216, 228, 250, 0.62)',
        history: '#eef4ff',
        scenario: '#4aa8ff',
        reference: 'rgba(148, 178, 224, 0.5)',
        area: 'rgba(74, 168, 255, 0.14)',
      }
    : {
        grid: 'rgba(15, 23, 42, 0.09)',
        axis: 'rgba(17, 24, 39, 0.56)',
        history: '#111827',
        scenario: '#0071e3',
        reference: 'rgba(15, 23, 42, 0.36)',
        area: 'rgba(0, 113, 227, 0.09)',
      };
}

function prepareCanvas(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return null;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  return { ctx, width, height };
}

export function drawSparkline(canvas, history) {
  const area = prepareCanvas(canvas);
  if (!area || history.length < 2) return;
  const color = getPalette();
  const { ctx, width, height } = area;
  const values = history.slice(-8);
  const min = Math.min(...values);
  const extent = Math.max(1, Math.max(...values) - min);
  ctx.strokeStyle = color.scenario;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  values.forEach((value, index) => {
    const x = 2 + index * (width - 4) / (values.length - 1);
    const y = height - 3 - (value - min) / extent * (height - 6);
    if (index) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.stroke();
}

export function drawTrend(canvas, history, forecast) {
  const area = prepareCanvas(canvas);
  if (!area) return;
  const color = getPalette();
  const { ctx, width, height } = area;
  const observations = history.slice(-6);
  const values = [...observations, ...forecast.values, ...forecast.baselineValues];
  const min = Math.max(0, Math.floor((Math.min(...values) - 5) / 10) * 10);
  const max = Math.ceil((Math.max(...values) + 5) / 10) * 10;
  const left = 34, right = width - 14, top = 18, bottom = height - 26;
  const center = left + (right - left) * .53;
  const projectY = value => bottom - (value - min) * (bottom - top) / (max - min);
  const pastX = index => left + index * (center - left) / (observations.length - 1);
  const futureX = month => center + month * (right - center) / forecast.months.at(-1);

  ctx.font = '11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.textAlign = 'right';
  const step = Math.ceil((max - min) / 4 / 5) * 5;
  for (let value = min; value <= max; value += step) {
    const y = projectY(value);
    ctx.fillStyle = color.axis;
    ctx.fillText(String(value), left - 8, y);
    ctx.strokeStyle = color.grid;
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
  }
  ctx.strokeStyle = color.grid;
  ctx.beginPath(); ctx.moveTo(center, top); ctx.lineTo(center, bottom); ctx.stroke();

  const past = observations.map((value, index) => [pastX(index), projectY(value)]);
  const future = forecast.values.map((value, index) => [futureX(forecast.months[index]), projectY(value)]);
  const [endX, endY] = future.at(-1);

  ctx.beginPath();
  ctx.moveTo(center, bottom);
  future.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.lineTo(right, bottom);
  ctx.closePath();
  ctx.fillStyle = color.area;
  ctx.fill();

  function line(points, stroke, weight, dashes) {
    ctx.setLineDash(dashes);
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  if (Math.abs(forecast.values.at(-1) - forecast.baseline) > .25) {
    const reference = forecast.baselineValues.map((value, index) => [futureX(forecast.months[index]), projectY(value)]);
    line(reference, color.reference, 1.3, [2, 5]);
  }
  line(past, color.history, 2.2, []);
  line(future, color.scenario, 2.2, [6, 4]);
  ctx.setLineDash([]);
  for (const [x, y, fill] of [[center, projectY(100), color.history], [endX, endY, color.scenario]]) {
    ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  }
  ctx.font = '600 12px "SF Mono", ui-monospace, monospace';
  ctx.fillStyle = color.scenario;
  ctx.fillText(String(forecast.end), right - 3, Math.max(9, endY - 12));
  ctx.fillStyle = color.axis;
  ctx.font = '10.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('过去 6 周', left, height - 9);
  ctx.textAlign = 'center';
  ctx.fillText('基准周', center, height - 9);
  ctx.textAlign = 'right';
  ctx.fillText('+' + forecast.months.at(-1) + ' 个月', right, height - 9);

  return [
    ...past.map(([x, y], index) => ({
      x, y, label: index === past.length - 1 ? '基准周' : '基准前 ' + (past.length - 1 - index) + ' 周',
      value: Math.round(observations[index]),
    })),
    ...future.slice(1).map(([x, y], index) => ({
      x, y, label: '+' + forecast.months[index + 1] + ' 个月', value: Math.round(forecast.values[index + 1]),
    })),
  ];
}
