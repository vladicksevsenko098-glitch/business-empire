// Иконки в виде SVG-контуров (сетка 24×24, цвет берётся из текста). Картинок-файлов нет: всё работает офлайн.
const P = {
  cafe: 'M5 8h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2',
  shop: 'M4 9l1-5h14l1 5M5 9v10h14V9M9 19v-5h6v5',
  barber: 'M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM7.5 7.5L20 17M7.5 16.5L20 7',
  bake: 'M4 14c0-4 4-7 8-7s8 3 8 7v3H4zM9 10v3M12 9v4M15 10v3',
  food: 'M4 11a8 6 0 0 1 16 0zM3 14h18M5 17h14v1a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z',
  wash: 'M3 15l2-6h14l2 6v4H3zM7 19v2M17 19v2M3 15h18',
  fact: 'M3 20V10l6 4v-4l6 4V6h3v14z',
  service: 'M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 1-2-2z',
  it: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 5l-4 14',
  rest: 'M6 3v8M4 3v5a2 2 0 0 0 4 0V3M6 11v10M18 3c-2 2-2 6 0 8v10',
  log: 'M2 6h11v10H2zM13 10h5l3 3v3h-8zM8 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM19 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z',
  hotel: 'M5 21V4h10v17M15 9h4v12M8 8h4M8 12h4M8 16h4M3 21h18',
  bank: 'M3 9l9-5 9 5zM5 10v8M9 10v8M15 10v8M19 10v8M3 21h18',
  air: 'M2 14l20-8-7 14-3-6z',
  media: 'M3 6h18v12H3zM9 21h6M10 10l5 2-5 2z',
  pharma: 'M8 4l12 12a4 4 0 0 1-6 6L2 10a4 4 0 0 1 6-6zM8 12l6-6',
  space: 'M12 2c4 3 5 8 3 13H9C7 10 8 5 12 2zM9 15l-3 4 4-1M15 15l3 4-4-1M13 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0z',
  energy: 'M13 2L4 14h7l-1 8 9-12h-7z',
  robo: 'M5 8h14v10H5zM12 4v4M9 12h.01M15 12h.01M9 16h6M2 12v3M22 12v3',
  holding: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  ocean: 'M3 17l2 3h14l2-3zM6 17V9h12v8M12 9V4M9 6h6M2 22c3-2 5 2 8 0s5 2 8 0',
  metal: 'M2 20l6-11 4 6 3-4 7 9zM8 9l-2-5M16 11l2-4',
  fund: 'M21 12a9 9 0 1 1-9-9v9zM15 3a9 9 0 0 1 6 6h-6z',
  sat: 'M9 9l6 6M4 14l6 6M14 4l6 6M10.5 7.5L7 11l6 6 3.5-3.5zM3 21c2-1 4-1 6 1',
  cure: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
  mega: 'M3 21V10h5v11M8 21V4h6v17M14 21V8h7v13M10 8h2M10 12h2M10 16h2',
  fusion: 'M13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7zM7 4c4 2 9 9 10 16M17 4c-4 2-9 9-10 16',
  ai: 'M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4M10 11h4v2h-4z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  galaxy: 'M12 3l2.2 5.5L20 9.3l-4.4 3.9L17 19l-5-3-5 3 1.4-5.8L4 9.3l5.8-.8z',
  // вкладки и интерфейс
  t_biz: 'M3 8h18v12H3zM9 8V5h6v3M3 13h18',
  t_fin: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  t_up: 'M12 20V5M6 11l6-6 6 6M5 20h14',
  t_city: 'M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11zM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  t_goal: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 13v4M8 20h8',
  t_ipo: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  t_shop: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  estate: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6',
  gem: 'M6 3h12l4 6-10 12L2 9zM2 9h20M9 3l-2 6 5 12M15 3l2 6-5 12',
  gear: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
};
export const ICON_NAMES = Object.keys(P);
export function icon(name, size = 24) {
  const d = P[name] || P.shop;
  return '<svg class="ic" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
}
