import {
  PROFILE,
  SELECTED_WORKS,
  AWARDS_BY_YEAR,
  EXTRA_ARCHIVE,
} from './fhbPortfolio.js';

export const CATEGORY_TABS = [
  { id: 'all', label: '全部作品', count: 19 },
  { id: 'ui', label: 'AI 产品与 UX 设计', count: 6 },
  { id: 'code', label: '设计与代码', count: 3 },
  { id: 'games', label: '游戏', count: 2 },
  { id: 'films', label: 'AI 影像', count: 8 },
];

const LABEL_MAP = {
  visitLive: '访问线上地址 ↗',
  liveSite: '线上体验 ↗',
  openLink: '查看作品 ↗',
  visitCarStudio: 'PC 协作现场 ↗',
  visitCarMobile: '移动端 App 预览 ↗',
  visitSatelliteDesign: '在 Figma 查看 ↗',
  visitDesignPortfolio: '更多项目与获奖案例 ↗',
  playCeladon: '电脑端试玩 ↗',
  viewKiroEntry: 'Kiroween 参赛页面 ↗',
  coldChainTitle: '食安达 · 冷链服务设计',
  coldChainArchiveMeta: '品牌设计与 PC 端、移动端组件库 · Figma / MasterGo',
  coldChainSummary:
    '我在 Figma 完成食安达品牌设计，在 MasterGo 搭建 PC 和移动端组件库。交付文件还列出了客户管理表单的字段规则与按钮行为。',
  coldChainBrand: '品牌设计 · Figma ↗',
  coldChainDesktop: 'PC 端组件 · MasterGo ↗',
  coldChainMobile: '移动端组件 · MasterGo ↗',
  coldChainSpecs: '字段与交互说明 · MasterGo ↗',
};

export function resolveLabel(key, fallback = '查看作品 ↗') {
  return LABEL_MAP[key] || fallback;
}

const rawBuckets = {
  ui: [
    SELECTED_WORKS.find((w) => w.id === 'huanhui-ai'),
    SELECTED_WORKS.find((w) => w.id === 'used-car-a2a'),
    ...EXTRA_ARCHIVE.designs,
    ...SELECTED_WORKS.filter((w) => w.category === 'ui'),
  ].filter(Boolean),
  code: SELECTED_WORKS.filter(
    (w) => w.category === 'code' && w.id !== 'huanhui-ai' && w.id !== 'used-car-a2a'
  ),
  games: SELECTED_WORKS.filter((w) => w.category === 'games'),
  films: EXTRA_ARCHIVE.films,
};

function normalizeWork(item, cat, index) {
  const workIndex = SELECTED_WORKS.indexOf(item);
  const id = item.id || `${cat}-${index + 1}`;
  const title = item.titleKey
    ? resolveLabel(item.titleKey, item.title)
    : item.titleZh || item.title;
  const subtitle = item.titleZh && item.title && item.titleZh !== item.title ? item.title : '';
  const typeLabel =
    workIndex !== -1
      ? item.type
      : item.id === 'cold-chain'
      ? 'Figma / MasterGo'
      : cat === 'films'
      ? 'AI 影像'
      : 'AI 产品与 UX 设计';
  const meta =
    workIndex !== -1
      ? item.stack
      : item.metaKey
      ? resolveLabel(item.metaKey, '')
      : item.metaZh || item.meta || '';
  const summary =
    workIndex !== -1
      ? item.summaryZh || item.summaryEn || ''
      : item.summaryKey
      ? resolveLabel(item.summaryKey, '')
      : item.summaryZh || item.summaryEn || '';

  const primaryUrl = item.liveUrl || item.url;
  const primaryLabel = item.primaryLabelKey
    ? resolveLabel(item.primaryLabelKey)
    : item.liveLabelKey
    ? resolveLabel(item.liveLabelKey)
    : workIndex !== -1
    ? '线上体验 ↗'
    : '查看作品 ↗';

  const relatedLinks = (item.relatedLinks || []).map((link) => ({
    url: link.url,
    label: link.labelKey ? resolveLabel(link.labelKey) : link.label || '相关链接 ↗',
  }));

  const caseLinks = (item.caseLinks || []).map((link) => ({
    url: link.url,
    label: link.labelKey ? resolveLabel(link.labelKey) : link.label || '查看详情 ↗',
  }));

  return {
    id,
    cat,
    catLabel: CATEGORY_TABS.find((c) => c.id === cat)?.label || cat,
    title,
    subtitle,
    typeLabel,
    year: item.year || '',
    role: item.role || '',
    meta,
    summary,
    highlights: item.highlights || [],
    cover: item.cover,
    gallery: item.gallery?.length ? item.gallery : [item.cover],
    primaryUrl,
    primaryLabel,
    sourceUrl: item.sourceUrl || '',
    sourceLabel: item.sourceLabel || '查看源码 ↗',
    relatedLinks,
    caseLinks,
  };
}

export const ALL_WORKS = [
  ...rawBuckets.ui.map((item, i) => normalizeWork(item, 'ui', i)),
  ...rawBuckets.code.map((item, i) => normalizeWork(item, 'code', i)),
  ...rawBuckets.games.map((item, i) => normalizeWork(item, 'games', i)),
  ...rawBuckets.films.map((item, i) => normalizeWork(item, 'films', i)),
];

export function getWorksByCategory(cat) {
  if (!cat || cat === 'all') return ALL_WORKS;
  return ALL_WORKS.filter((w) => w.cat === cat);
}

export function getWorkById(id) {
  return ALL_WORKS.find((w) => w.id === id) || null;
}

export const FEATURED_AWARDS = [
  {
    id: 'award-vacat',
    title: '瓦卡奖（VACAT）· 艺术海报银奖',
    subtitle: '2024 · 《只此青绿》',
    photos: [
      {
        src: './assets/awards/vacat-silver-ceremony.jpg',
        caption: '2024 瓦卡奖银奖颁奖合影',
      },
      {
        src: './assets/awards/vacat-silver-trophy.webp',
        caption: '瓦卡奖艺术海报银奖奖杯',
      },
    ],
    links: [
      { label: '官方获奖名单 ↗', url: 'https://vacavaca.cn/assets/awards/vacat-2024-images.jpg' },
      { label: '飞书赛事档案 ↗', url: 'https://bq174624sr.feishu.cn/docx/BzFqdfqV6oGOvcx66ELc0dgwnDe' },
    ],
  },
  {
    id: 'award-artist100',
    title: 'NVIDIA Studio × 站酷百大艺术家',
    subtitle: '2024 · 新锐艺术家 · 《Tabernaculum》',
    photos: [
      {
        src: './assets/awards/nvidia-artist100.webp',
        caption: 'NVIDIA Studio × 站酷百大艺术家获奖证书',
      },
    ],
    links: [
      { label: '在站酷查看短片 ↗', url: 'https://www.zcool.com.cn/work/ZNjg0ODUzNTY=.html' },
    ],
  },
  {
    id: 'award-kan-tai-keung',
    title: '靳埭强设计奖',
    subtitle: '2022 · UI 设计类专业组 · 优秀奖',
    photos: [
      {
        src: './assets/awards/kan-tai-keung-certificate.webp',
        caption: '靳埭强设计奖 UI 设计类专业组优秀奖证书',
      },
    ],
    links: [
      { label: '飞书证书档案 ↗', url: 'https://bq174624sr.feishu.cn/docx/HSXWdr3MroxHE1x7pvEcDZ4Fn6c' },
      { label: '在 Figma 查看设计 ↗', url: 'https://www.figma.com/design/DkbcyRQ2vCfs6YkIB6dmut/fuhongbo?node-id=30-10090' },
    ],
  },
];

export const TALKS_DATA = {
  title: '在 WaytoAGI 分享幻绘 AI',
  summary:
    '我在现场介绍了幻绘 AI。这是一款面向中小商家和电商运营者的视觉工具，帮助他们用手头的商品资料生成主图和详情页素材。',
  photos: [
    {
      src: './assets/events/waytoagi-huanhui-talk.webp',
      caption: '傅鸿博在 WaytoAGI 现场分享',
    },
    {
      src: './assets/events/waytoagi-huanhui-stage.webp',
      caption: '场馆弧形大屏展示幻绘 AI',
    },
  ],
  links: [
    {
      label: '活动照片直播 ↗',
      url: 'https://m.alltuu.com/album/bd8a52e8911b19adcd2f6460d232da8b/?from=appmessage&menu=live',
    },
    { label: '微信视频号 ↗', url: 'https://weixin.qq.com/sph/A322NEKk07' },
    { label: '体验幻绘 AI ↗', url: 'https://huanhui-ai.pages.dev/' },
  ],
};

export const CONTACT_DATA = {
  email: '1071850176@qq.com',
  mailto: 'mailto:1071850176@qq.com',
  aboutZh: PROFILE.aboutZh,
  aboutEn: PROFILE.aboutEn,
  links: [
    { label: 'GitHub · iiiiihb66 ↗', url: PROFILE.github },
    { label: 'fhbweb 交互设计舱 ↗', url: PROFILE.fhbweb },
    { label: 'Bilibili AI 影像 ↗', url: PROFILE.bilibili },
    { label: 'UI 部门作品集 ↗', url: 'https://ui-department-portfolio.pages.dev/' },
  ],
};

export { AWARDS_BY_YEAR, PROFILE };
