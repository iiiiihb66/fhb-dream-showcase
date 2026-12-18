export const ACTS = [
  {
    id: 'touch',
    index: 0,
    num: '01',
    name: '触碰',
    dwellStart: 0,
    dwellEnd: 4,
    jumpP: 0,
    exitStart: 4,
    exitEnd: 12,
    anchorP: 8,
    line1: '我把想象',
    line2: '变成可以触碰的世界。',
    note: '傅鸿博 / 交互设计师',
    ctaLabel: '开始探索 ↓',
    ctaAction: 'start-explore',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '向下滚动，或轻触悬停液滴继续',
  },
  {
    id: 'shape',
    index: 1,
    num: '02',
    name: '塑形',
    dwellStart: 12,
    dwellEnd: 17,
    jumpP: 14,
    exitStart: 17,
    exitEnd: 26,
    anchorP: 22,
    line1: '看见轨迹',
    line2: '也看见覆盖范围。',
    note: '卫星遥感平台',
    ctaLabel: '查看项目 ↗',
    ctaAction: 'open-satellite',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '点选或悬停三层地图可抬升查看 · 再次点击复位',
  },
  {
    id: 'empower',
    index: 2,
    num: '03',
    name: '赋能',
    dwellStart: 26,
    dwellEnd: 31,
    jumpP: 28,
    exitStart: 31,
    exitEnd: 40,
    anchorP: 36,
    line1: '同一件商品',
    line2: '不同的画面。',
    note: '幻绘 AI',
    ctaLabel: '切换布景',
    ctaAction: 'cycle-preset',
    secondaryLabel: '查看项目 ↗',
    secondaryAction: 'open-huanhui',
    hint: '场景示意（三套离线预设）· 点击镜片或横拖切换布景',
  },
  {
    id: 'palm-world',
    index: 3,
    num: '04',
    name: '掌中世界',
    dwellStart: 40,
    dwellEnd: 45,
    jumpP: 42,
    exitStart: 45,
    exitEnd: 54,
    anchorP: 50,
    line1: '父亲画了一座塔。',
    line2: '我想走进去。',
    note: '青瓷云塔',
    ctaLabel: '进入云塔',
    ctaAction: 'enter-tower',
    secondaryLabel: '查看原作 ↗',
    secondaryAction: 'open-tower',
    hint: '在塔前横拖可 ±30° 绕塔观察 · 向下滚动穿门入塔',
  },
  {
    id: 'out-of-control',
    index: 4,
    num: '05',
    name: '失控',
    dwellStart: 54,
    dwellEnd: 58,
    jumpP: 56,
    exitStart: 58,
    exitEnd: 68,
    anchorP: 62,
    line1: '失去控制的',
    line2: '那一瞬间。',
    note: '游戏与动态影像',
    ctaLabel: '观看慢镜',
    ctaAction: 'watch-slowmo',
    secondaryLabel: '游戏与影像',
    secondaryAction: 'open-index-games',
    hint: '继续向下滚动或点「观看慢镜」体验追逐、压缩与分离',
  },
  {
    id: 'memory',
    index: 5,
    num: '06',
    name: '记忆',
    dwellStart: 68,
    dwellEnd: 73,
    jumpP: 70,
    exitStart: 73,
    exitEnd: 82,
    anchorP: 78,
    line1: '时间停下',
    line2: '记忆浮现。',
    note: '影像、获奖与分享',
    ctaLabel: '探索记忆',
    ctaAction: 'open-memory-menu',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '点击右侧三片透镜（影像 / 获奖 / 分享）原地打开真实记录',
  },
  {
    id: 'creator',
    index: 6,
    num: '07',
    name: '造物者',
    dwellStart: 82,
    dwellEnd: 87,
    jumpP: 84,
    exitStart: 87,
    exitEnd: 96,
    anchorP: 92,
    line1: '你好，',
    line2: '我是傅鸿博。',
    note: '产品与交互设计师',
    ctaLabel: '关于我 ↗',
    ctaAction: 'open-about',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '继续向前靠近工作室窗面，指尖即将相遇',
  },
  {
    id: 'next-creation',
    index: 7,
    num: '08',
    name: '下一次创造',
    dwellStart: 96,
    dwellEnd: 100,
    jumpP: 100,
    exitStart: 100,
    exitEnd: 100,
    anchorP: 100,
    line1: '下一个世界，',
    line2: '我们一起创造。',
    note: '联系傅鸿博',
    ctaLabel: '发邮件 ↗',
    ctaAction: 'send-email',
    secondaryLabel: '复制邮箱',
    secondaryAction: 'copy-email',
    tertiaryLabel: '重新体验',
    tertiaryAction: 'replay-loop',
    hint: '主线已至终点 · 点击「重新体验」主动回看液滴再生',
  },
];

export const KEYFRAME_ROWS = [
  { id: 1, name: '触碰', type: '停留', axis: 'p', val: 0 },
  { id: 2, name: '指尖压膜', type: '转场', axis: 'p', val: 8 },
  { id: 3, name: '塑形', type: '停留', axis: 'p', val: 14 },
  { id: 4, name: '牵丝离图', type: '转场', axis: 'p', val: 22 },
  { id: 5, name: '赋能', type: '停留', axis: 'p', val: 28 },
  { id: 6, name: '球中塔影', type: '转场', axis: 'p', val: 36 },
  { id: 7, name: '掌中世界', type: '停留', axis: 'p', val: 42 },
  { id: 8, name: '穿塔仰视', type: '转场', axis: 'p', val: 50 },
  { id: 9, name: '失控', type: '停留', axis: 'p', val: 56 },
  { id: 10, name: '接触峰值', type: '转场', axis: 'p', val: 62 },
  { id: 11, name: '记忆', type: '停留', axis: 'p', val: 70 },
  { id: 12, name: '指纹与胶片', type: '转场', axis: 'p', val: 78 },
  { id: 13, name: '造物者', type: '停留', axis: 'p', val: 84 },
  { id: 14, name: '两指相遇', type: '转场', axis: 'p', val: 92 },
  { id: 15, name: '下一次创造', type: '停留', axis: 'p', val: 100 },
  { id: 16, name: '液滴再生', type: '转场', axis: 'r', val: 0.7 },
];

export const ACT_3_PRESETS = [
  { id: 'neutral', name: '中性哑光', desc: '漫射柔光棚拍底色' },
  { id: 'vertical', name: '竖向纹理', desc: '纵向玻璃条纹折射光感' },
  { id: 'hardlight', name: '侧向硬光', desc: '锐利斜射高光与深影对比' },
];

export const MAP_LAYERS = [
  { id: 0, name: '顶层 · 卫星轨道与蓝点定位', tag: '过境轨迹预测' },
  { id: 1, name: '中层 · 海岸线矢量与测绘网格', tag: '多光谱地理底图' },
  { id: 2, name: '底层 · 覆盖条带与星地投影', tag: '成像覆盖范围' },
];

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function getActiveActByP(p) {
  const clamped = clamp(p, 0, 100);
  for (let i = 0; i < ACTS.length; i++) {
    const act = ACTS[i];
    const prevAnchor = i === 0 ? -1 : ACTS[i - 1].anchorP;
    const nextAnchor = i === ACTS.length - 1 ? 101 : act.anchorP;
    if (clamped >= prevAnchor && clamped < nextAnchor) {
      return act;
    }
  }
  return ACTS[ACTS.length - 1];
}

export function getActCopyState(p) {
  const clamped = clamp(p, 0, 100);
  for (let i = 0; i < ACTS.length; i++) {
    const act = ACTS[i];
    if (clamped >= act.dwellStart && clamped <= act.dwellEnd) {
      return { act, opacity: 1, interactive: true, phase: 'dwell' };
    }
    if (i < ACTS.length - 1) {
      const next = ACTS[i + 1];
      if (clamped > act.dwellEnd && clamped < next.dwellStart) {
        const span = next.dwellStart - act.dwellEnd;
        const localT = (clamped - act.dwellEnd) / span;
        if (localT <= 0.18) {
          const opacity = 1 - smoothstep(0, 0.18, localT);
          return { act, opacity, interactive: opacity > 0.25, phase: 'fade-out' };
        }
        if (localT >= 0.82) {
          const opacity = smoothstep(0.82, 1, localT);
          return { act: next, opacity, interactive: opacity > 0.25, phase: 'fade-in' };
        }
        const nearAct = localT < 0.5 ? act : next;
        return { act: nearAct, opacity: 0, interactive: false, phase: 'transit' };
      }
    }
  }
  return { act: ACTS[ACTS.length - 1], opacity: 1, interactive: true, phase: 'dwell' };
}

export function getTransitionDebugInfo(p) {
  const clamped = clamp(p, 0, 100);
  for (let i = 0; i < ACTS.length - 1; i++) {
    const a = ACTS[i];
    const b = ACTS[i + 1];
    if (clamped >= a.dwellStart && clamped <= a.dwellEnd) {
      return { actNum: a.num, actName: a.name, transitPct: 0, label: `${a.num} ${a.name} · 停留` };
    }
    if (clamped > a.dwellEnd && clamped < b.dwellStart) {
      const pct = Math.round(((clamped - a.dwellEnd) / (b.dwellStart - a.dwellEnd)) * 100);
      return {
        actNum: clamped < a.anchorP ? a.num : b.num,
        actName: `${a.name}→${b.name}`,
        transitPct: pct,
        label: `${a.num}→${b.num} 转场 ${pct}%`,
      };
    }
  }
  const last = ACTS[ACTS.length - 1];
  return { actNum: last.num, actName: last.name, transitPct: 0, label: `${last.num} ${last.name} · 终点` };
}

export function getMaxScrollDistance() {
  const track = document.getElementById('scroll-track');
  if (!track) return Math.max(1, window.innerHeight * 8);
  return Math.max(1, track.offsetHeight - window.innerHeight);
}

export function scrollYToP(y) {
  const max = getMaxScrollDistance();
  return clamp((y / max) * 100, 0, 100);
}

export function pToScrollY(p) {
  const max = getMaxScrollDistance();
  return (clamp(p, 0, 100) / 100) * max;
}
