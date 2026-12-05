(() => {
  const root = document.documentElement;
  const modeBtn = document.getElementById('modeBtn');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  // 1. 深浅液态玻璃切换 + 偏好记忆
  function applyTheme(theme) {
    root.dataset.theme = theme;
    if (modeBtn) {
      modeBtn.textContent = theme === 'light' ? '深色玻璃' : '极光浅色';
      modeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
    }
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'light' ? '#f2f5fb' : '#070b14');
    }
  }

  try {
    const saved = localStorage.getItem('bi-lab-theme');
    if (saved === 'dark' || saved === 'light') {
      applyTheme(saved);
    }
  } catch (_) {
    // 隐私模式下忽略存储读取
  }

  if (modeBtn) {
    modeBtn.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try {
        localStorage.setItem('bi-lab-theme', next);
      } catch (_) {}
    });
  }

  // 2. 四步决策链路点击与滚动联动高亮
  const nodes = Array.from(document.querySelectorAll('.pipe-node'));
  const setActive = (id) => {
    nodes.forEach((n) => n.classList.toggle('active', n.dataset.target === id));
  };

  nodes.forEach((node) => {
    node.addEventListener('click', () => setActive(node.dataset.target));
  });

  if ('IntersectionObserver' in window) {
    const sections = nodes
      .map((n) => document.getElementById(n.dataset.target))
      .filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: '-28% 0px -45% 0px', threshold: [0.2, 0.5] }
    );
    sections.forEach((sec) => observer.observe(sec));
  }

  // 3. 3D 悬停微视差倾角（遵循减少动态效果偏好）
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (!reducedMotion && finePointer) {
    document.querySelectorAll('.tilt-frame').forEach((frame) => {
      frame.addEventListener('mousemove', (e) => {
        const rect = frame.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        frame.style.transform = `rotateY(${(x * 8).toFixed(2)}deg) rotateX(${(-y * 6).toFixed(2)}deg) translateY(-3px)`;
      });
      frame.addEventListener('mouseleave', () => {
        frame.style.transform = 'rotateY(0deg) rotateX(0deg) translateY(0)';
      });
    });
  }
})();
