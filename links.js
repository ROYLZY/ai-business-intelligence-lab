const hosted = location.hostname.toLowerCase() === 'roylzy.github.io';
if (hosted) {
  const source = document.querySelector('[data-public-source]');
  source.hidden = false;
  document.querySelector('[data-method]').href = source.href + '/blob/main/docs/methodology.md';
}
