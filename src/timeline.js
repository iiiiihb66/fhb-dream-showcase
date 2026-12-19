const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
export const ACTIVE_SET = params.get('set') === 'plan3' ? 'plan3' : 'plan1';

export const PLAN1_PLATE_URLS = [
  './assets/cinema/plan1/01-touch.webp',
  './assets/cinema/plan1/02-shape.webp',
  './assets/cinema/plan1/03-tower.webp',
  './assets/cinema/plan1/04-memory.webp',
  './assets/cinema/plan1/05-create.webp',
];

export const PLAN3_PLATE_URLS = [
  './assets/cinema/plan3/d1-creator.webp',
  './assets/cinema/plan3/d2-meet.webp',
  './assets/cinema/plan3/d3-palm.webp',
  './assets/cinema/plan3/d4-thread.webp',
];

export const PLATE_URLS = ACTIVE_SET === 'plan3' ? PLAN3_PLATE_URLS : PLAN1_PLATE_URLS;

const ACTS_PLAN1 = [
  {
    id: 'touch',
    index: 0,
    num: '01',
    name: '触碰',
    dwellStart: 0,
    dwellEnd: 9,
    jumpP: 0,
    exitStart: 9,
    exitEnd: 21,
    anchorP: 15,
    line1: '我把想象',
    line2: '变成可以触碰的世界。',
    note: '傅鸿博 · 产品与交互设计师',
    ctaLabel: '开始探索 ↓',
    ctaAction: 'start-explore',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '向下滚动进入电影胶片光学世界 · 顶部可随时切换「方案 1 / 方案 3」',
  },
  {
    id: 'shape',
    index: 1,
    num: '02',
    name: '造器',
    dwellStart: 21,
    dwellEnd: 32,
    jumpP: 25,
    exitStart: 32,
    exitEnd: 44,
    anchorP: 38,
    line1: '以系统与光学，',
    line2: '重塑 AI 产品体验。',
    note: '卫星遥感平台 · 幻绘 AI · 选车有据',
    ctaLabel: '查看项目详情 ↗',
    ctaAction: 'open-selected-shape',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '点选上方项目标签切换摘要，随时打开完整案例与设计系统',
  },
  {
    id: 'tower',
    index: 2,
    num: '03',
    name: '入境',
    dwellStart: 44,
    dwellEnd: 55,
    jumpP: 48,
    exitStart: 55,
    exitEnd: 67,
    anchorP: 61,
    line1: '父亲画了一座塔，',
    line2: '我想让人走进去。',
    note: '青瓷云塔 · 3D 互动叙事',
    ctaLabel: '查看云塔详情 ↗',
    ctaAction: 'open-tower',
    secondaryLabel: '电脑端试玩 ↗',
    secondaryAction: 'play-tower',
    hint: '以父亲黑白钢笔画为起点构建的 Three.js 浏览器步行与飞行世界',
  },
  {
    id: 'memory',
    index: 3,
    num: '04',
    name: '记忆',
    dwellStart: 67,
    dwellEnd: 78,
    jumpP: 71,
    exitStart: 78,
    exitEnd: 89,
    anchorP: 84,
    line1: '时间停下，',
    line2: '记忆与实证浮现。',
    note: 'AI 影像 · 荣誉证书 · WaytoAGI 分享',
    ctaLabel: '探索记忆',
    ctaAction: 'open-memory-menu',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '点击右侧任意光学透镜标签，原地打开影像作品、获奖实证或现场分享',
  },
  {
    id: 'create',
    index: 4,
    num: '05',
    name: '共创',
    dwellStart: 89,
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

const ACTS_PLAN3 = [
  {
    id: 'creator',
    index: 0,
    num: '01',
    name: '造物者',
    dwellStart: 0,
    dwellEnd: 14,
    jumpP: 0,
    exitStart: 14,
    exitEnd: 27,
    anchorP: 21,
    line1: '你好，',
    line2: '我是傅鸿博。',
    note: '产品与交互设计师 · 分镜 D 原构图 1080p 去字恢复',
    ctaLabel: '关于我 ↗',
    ctaAction: 'open-about',
    secondaryLabel: '作品索引 ↗',
    secondaryAction: 'open-index',
    hint: '方案 3：100% 保留 Codex 分镜板 D 原四格构图，抹除烤字与按钮并重绘至 1920×1080',
  },
  {
    id: 'meet',
    index: 1,
    num: '02',
    name: '相遇',
    dwellStart: 27,
    dwellEnd: 41,
    jumpP: 33,
    exitStart: 41,
    exitEnd: 59,
    anchorP: 50,
    line1: '真实与想象，',
    line2: '在此刻轻触。',
    note: 'AI 产品 · 交互工程 · 青瓷云塔 · 19 件作品',
    ctaLabel: '浏览全部作品 ↗',
    ctaAction: 'open-index',
    secondaryLabel: '',
    secondaryAction: '',
    hint: '真人指尖与透明玻璃指尖隔着柔光轻触 · 点击可随时打开完整作品索引',
  },
  {
    id: 'palm',
    index: 2,
    num: '03',
    name: '掌心',
    dwellStart: 59,
    dwellEnd: 73,
    jumpP: 66,
    exitStart: 73,
    exitEnd: 87,
    anchorP: 80,
    line1: '下一个世界，',
    line2: '我们一起创造。',
    note: '开放合作、产品设计与创意工程交流',
    ctaLabel: '发邮件 ↗',
    ctaAction: 'send-email',
    secondaryLabel: '复制邮箱',
    secondaryAction: 'copy-email',
    hint: '点击即可联系交流，顶部随时切换回「方案 1 · 五幕重绘」横向对比',
  },
  {
    id: 'thread',
    index: 3,
    num: '04',
    name: '再生',
    dwellStart: 87,
    dwellEnd: 100,
    jumpP: 100,
    exitStart: 100,
    exitEnd: 100,
    anchorP: 100,
    line1: '每一次结束，',
    line2: '都是新的开始。',
    note: 'AI 影像 · 荣誉证书 · WaytoAGI 分享',
    ctaLabel: '探索记忆',
    ctaAction: 'open-memory-menu',
    secondaryLabel: '重新体验',
    secondaryAction: 'replay-loop',
    hint: '分镜板 D 四格恢复演示已至终点 · 点击「重新体验」回到开场',
  },
];

export const ACTS = ACTIVE_SET === 'plan3' ? ACTS_PLAN3 : ACTS_PLAN1;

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
        if (t <= 0.22) {
          const opacity = 1 - smoothstep(0, 0.22, t);
          return { act, opacity, interactive: opacity > 0.35 };
        }
        if (t >= 0.78) {
          const opacity = smoothstep(0.78, 1, t);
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
  if (!track) return Math.max(1, window.innerHeight * 4);
  return Math.max(1, track.offsetHeight - window.innerHeight);
}

export function scrollYToP(y) {
  return clamp((y / getMaxScrollDistance()) * 100, 0, 100);
}

export function pToScrollY(p) {
  return (clamp(p, 0, 100) / 100) * getMaxScrollDistance();
}
