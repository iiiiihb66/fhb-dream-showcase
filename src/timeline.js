export const PLATE_URLS = [
  './assets/cinema/d8-plates/01.webp',
  './assets/cinema/d8-plates/02.webp',
  './assets/cinema/d8-plates/03.webp',
  './assets/cinema/d8-plates/04.webp',
  './assets/cinema/d8-plates/05.webp',
  './assets/cinema/d8-plates/06.webp',
  './assets/cinema/d8-plates/07.webp',
  './assets/cinema/d8-plates/08.webp',
];

export const ACTS = [
  {
    id: 'touch',
    index: 0,
    num: '01',
    name: '触碰',
    dwellStart: 0,
    dwellEnd: 6,
    jumpP: 0,
    exitStart: 6,
    exitEnd: 13.5,
    anchorP: 9.75,
    line1: '我把想象',
    line2: '变成可以触碰的世界。',
    note: '傅鸿博 · 产品与交互设计师',
    ctaLabel: '开始探索 ↓',
    ctaAction: 'start-explore',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '向下滚动进入分镜 D 八幕分层穿塔空间 · 移动鼠标感受 2.5D 光学视差',
  },
  {
    id: 'shape',
    index: 1,
    num: '02',
    name: '造器',
    dwellStart: 13.5,
    dwellEnd: 20,
    jumpP: 16.5,
    exitStart: 20,
    exitEnd: 27.5,
    anchorP: 23.75,
    line1: '以系统与光学，',
    line2: '重塑 AI 产品体验。',
    note: '卫星遥感平台 · 幻绘 AI · 选车有据',
    ctaLabel: '查看项目详情 ↗',
    ctaAction: 'open-selected-shape',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '点选项目标签，右侧玻璃等高线平板随层级实时抬升聚焦',
  },
  {
    id: 'tower',
    index: 2,
    num: '03',
    name: '入境',
    dwellStart: 27.5,
    dwellEnd: 34,
    jumpP: 30.5,
    exitStart: 34,
    exitEnd: 41.5,
    anchorP: 37.75,
    line1: '父亲画了一座塔，',
    line2: '我想让人走进去。',
    note: '青瓷云塔 · 3D 互动叙事',
    ctaLabel: '查看云塔详情 ↗',
    ctaAction: 'open-tower',
    secondaryLabel: '电脑端试玩 ↗',
    secondaryAction: 'play-tower',
    hint: '继续向下滚动，镜头即将推入青瓷云塔内部仰望天井',
  },
  {
    id: 'shaft',
    index: 3,
    num: '04',
    name: '穿塔',
    dwellStart: 41.5,
    dwellEnd: 51,
    jumpP: 45,
    exitStart: 51,
    exitEnd: 57.5,
    anchorP: 54.25,
    line1: '穿过塔心，',
    line2: '抬头看见天光。',
    note: '八角井道 · 连续景深穿行',
    ctaLabel: '进入云塔世界 ↗',
    ctaAction: 'play-tower',
    secondaryLabel: '查看建筑草图',
    secondaryAction: 'open-tower',
    hint: '随滚轮持续穿越四层八角井道与悬空蓝珠，感受连续纵深推进',
  },
  {
    id: 'memory',
    index: 4,
    num: '05',
    name: '记忆',
    dwellStart: 57.5,
    dwellEnd: 64,
    jumpP: 60.5,
    exitStart: 64,
    exitEnd: 71,
    anchorP: 67.5,
    line1: '时间停下，',
    line2: '记忆与实证浮现。',
    note: 'AI 影像 · 荣誉证书 · WaytoAGI 分享',
    ctaLabel: '探索记忆',
    ctaAction: 'open-memory-menu',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '悬停或点击右侧三枚光学透镜标签，原地打开影像、实证或分享',
  },
  {
    id: 'creator',
    index: 5,
    num: '06',
    name: '造物者',
    dwellStart: 71,
    dwellEnd: 77.5,
    jumpP: 74,
    exitStart: 77.5,
    exitEnd: 84.5,
    anchorP: 81,
    line1: '你好，',
    line2: '我是傅鸿博。',
    note: '写代码的设计师 · 工作室与桌角云塔',
    ctaLabel: '关于我 ↗',
    ctaAction: 'open-about',
    secondaryLabel: '作品索引 ↗',
    secondaryAction: 'open-index',
    hint: '前景人物、桌角小云塔与雾面窗景独立分层视差移动',
  },
  {
    id: 'meet',
    index: 6,
    num: '07',
    name: '相遇',
    dwellStart: 84.5,
    dwellEnd: 91,
    jumpP: 87.5,
    exitStart: 91,
    exitEnd: 95.5,
    anchorP: 93.25,
    line1: '真实与想象，',
    line2: '在此刻轻触。',
    note: '人类直觉 × 工程与 AI 介质',
    ctaLabel: '浏览全部作品 ↗',
    ctaAction: 'open-index',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '滚动控制真人指尖与透明玻璃指尖隔着竖直光缝缓缓相向靠近',
  },
  {
    id: 'create',
    index: 7,
    num: '08',
    name: '共创',
    dwellStart: 95.5,
    dwellEnd: 100,
    jumpP: 100,
    exitStart: 100,
    exitEnd: 100,
    anchorP: 100,
    line1: '下一个世界，',
    line2: '我们一起创造。',
    note: '开放合作、产品设计与创意工程交流',
    ctaLabel: '发邮件 ↗',
    ctaAction: 'send-email',
    secondaryLabel: '复制邮箱',
    secondaryAction: 'copy-email',
    tertiaryLabel: '重新体验',
    tertiaryAction: 'replay-loop',
    hint: '主线已至终点 · 也可通过「关于」或「作品索引 ↗」深入查看全部 19 件作品',
  },
];

export const SHAPE_WORKS = [
  {
    id: 'satellite-gis',
    label: '卫星遥感平台',
    summary: '全球空间数据统筹与卫星遥感任务调度，整合过境轨迹预测、多光谱覆盖与 GIS 层级交互。',
  },
  {
    id: 'huanhui-ai',
    label: '幻绘 AI',
    summary: '面向中小商家的电商视觉生成工作流，从单张商品白底图提炼卖点、版式并批量生成详情页。',
  },
  {
    id: 'used-car-a2a',
    label: '选车有据 A2A',
    summary: '多智能体 A2A 二手车协作工作台，自然语言提出需求并实时观测选车、查档、估价与议价协作流。',
  },
];

export const MEMORY_HOTSPOTS = [
  {
    tab: 'films',
    kicker: 'AI 影像',
    title: '《明天的孩子》等 8 部作品',
    desktopPos: { left: '55%', top: '34%' },
  },
  {
    tab: 'awards',
    kicker: '荣誉实证',
    title: '瓦卡奖 · 百大艺术家 · 靳埭强',
    desktopPos: { left: '80%', top: '38%' },
  },
  {
    tab: 'talks',
    kicker: '现场分享',
    title: 'WaytoAGI 幻绘 AI 演讲',
    desktopPos: { left: '63%', top: '76%' },
  },
];

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

export function getActiveActByP(p) {
  const clamped = clamp(p, 0, 100);
  for (let i = 0; i < ACTS.length; i++) {
    const act = ACTS[i];
    const prevAnchor = i === 0 ? -1 : ACTS[i - 1].anchorP;
    const nextAnchor = i === ACTS.length - 1 ? 101 : act.anchorP;
    if (clamped >= prevAnchor && clamped < nextAnchor) return act;
  }
  return ACTS[ACTS.length - 1];
}

export function getActCopyState(p) {
  const clamped = clamp(p, 0, 100);
  for (let i = 0; i < ACTS.length; i++) {
    const act = ACTS[i];
    if (clamped >= act.dwellStart && clamped <= act.dwellEnd) {
      return { act, opacity: 1, interactive: true };
    }
    if (i < ACTS.length - 1) {
      const next = ACTS[i + 1];
      if (clamped > act.dwellEnd && clamped < next.dwellStart) {
        const span = next.dwellStart - act.dwellEnd;
        const t = (clamped - act.dwellEnd) / span;
        if (t <= 0.24) {
          const opacity = 1 - smoothstep(0, 0.24, t);
          return { act, opacity, interactive: opacity > 0.35 };
        }
        if (t >= 0.76) {
          const opacity = smoothstep(0.76, 1, t);
          return { act: next, opacity, interactive: opacity > 0.35 };
        }
        return { act: t < 0.5 ? act : next, opacity: 0, interactive: false };
      }
    }
  }
  return { act: ACTS[ACTS.length - 1], opacity: 1, interactive: true };
}

export function getStageSampleParams(p) {
  const clamped = clamp(p, 0, 100);
  for (let i = 0; i < ACTS.length - 1; i++) {
    const cur = ACTS[i];
    const nxt = ACTS[i + 1];
    if (clamped <= cur.dwellEnd) {
      return { fromIdx: i, toIdx: i, mix: 0 };
    }
    if (clamped < nxt.dwellStart) {
      const u = (clamped - cur.dwellEnd) / (nxt.dwellStart - cur.dwellEnd);
      return { fromIdx: i, toIdx: i + 1, mix: smoothstep(0, 1, u) };
    }
  }
  return { fromIdx: ACTS.length - 1, toIdx: ACTS.length - 1, mix: 0 };
}

export function getMaxScrollDistance() {
  const track = document.getElementById('scroll-track');
  if (!track) return Math.max(1, window.innerHeight * 7);
  return Math.max(1, track.offsetHeight - window.innerHeight);
}

export function scrollYToP(y) {
  return clamp((y / getMaxScrollDistance()) * 100, 0, 100);
}

export function pToScrollY(p) {
  return (clamp(p, 0, 100) / 100) * getMaxScrollDistance();
}
