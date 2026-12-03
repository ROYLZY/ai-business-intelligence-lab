const color = { grid: '#dce1dc', axis: '#535a56', history: '#252c28', scenario: '#456756', reference: '#697b75' };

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
  const { ctx, width, height } = area;
  const values = history.slice(-8);
  const min = Math.min(...values);
  const extent = Math.max(1, Math.max(...values) - min);
  ctx.strokeStyle = color.scenario;
  ctx.lineWidth = 1.1;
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
  const { ctx, width, height } = area;
  const observations = history.slice(-6);
  const values = [...observations, ...forecast.values, ...forecast.baselineValues];
  const min = Math.max(0, Math.floor((Math.min(...values) - 5) / 10) * 10);
  const max = Math.ceil((Math.max(...values) + 5) / 10) * 10;
  const left = 31, right = width - 12, top = 17, bottom = height - 26;
  const center = left + (right - left) * .53;
  const projectY = value => bottom - (value - min) * (bottom - top) / (max - min);
  const pastX = index => left + index * (center - left) / (observations.length - 1);
  const futureX = month => center + month * (right - center) / forecast.months.at(-1);

  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.textAlign = 'right';
  const step = Math.ceil((max - min) / 4 / 5) * 5;
  for (let value = min; value <= max; value += step) {
    const y = projectY(value);
    ctx.fillStyle = color.axis;
    ctx.fillText(String(value), left - 7, y);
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
  ctx.fillStyle = '#55785b12';
  ctx.fill();

  function line(points, stroke, weight, dashes) {
    ctx.setLineDash(dashes);
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
  if (Math.abs(forecast.values.at(-1) - forecast.baseline) > .25) {
    const reference = forecast.baselineValues.map((value, index) => [futureX(forecast.months[index]), projectY(value)]);
    line(reference, color.reference, 1.2, [2, 5]);
  }
  line(past, color.history, 1.8, []);
  line(future, color.scenario, 1.8, [5, 4]);
  ctx.setLineDash([]);
  for (const [x, y, fill] of [[center, projectY(100), color.history], [endX, endY, color.scenario]]) {
    ctx.beginPath(); ctx.arc(x, y, 2.8, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  }
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = color.scenario;
  ctx.fillText(String(forecast.end), right - 3, Math.max(7, endY - 10));
  ctx.fillStyle = color.axis;
  ctx.font = '10px system-ui, sans-serif';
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
