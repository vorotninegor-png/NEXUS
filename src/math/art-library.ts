import type { MathObject, MotionSettings } from '../types';
export interface ArtProject {
  id: string;
  name: string;
  description: string;
  objects: MathObject[];
  bounds: [number, number, number, number];
}
const colors = {
  violet: '#ab8bfa',
  pink: '#ee87b2',
  mint: '#68cfbd',
  gold: '#f2b76f',
  blue: '#74aaf2',
  ink: '#262330',
  paper: '#e6ddfa',
};
function item(
  expression: string,
  name: string,
  color = colors.violet,
  fill = false,
  layer = 0,
  gradient?: string,
): MathObject {
  return {
    id: crypto.randomUUID(),
    expression,
    name,
    color,
    fill,
    layer,
    gradient,
    visible: true,
    opacity: 1,
    width: 2,
    folder: name.split(' · ')[0],
    dimension: '2d',
  };
}
const round = (n: number) => Number(n.toPrecision(9));
const circle = (x: number, y: number, r: number) => `(x-(${x}))^2+(y-(${y}))^2=${round(r * r)}`;
const ellipse = (x: number, y: number, a: number, b: number) =>
  `(x-(${x}))^2/${round(a * a)}+(y-(${y}))^2/${round(b * b)}=1`;
export const ART_CATALOG = [
  { id: 'cat', name: 'Кот', description: 'Окружности, эллипсы и несколько точных линий' },
  { id: 'heart', name: 'Сердце', description: 'Параметрическая кривая с тригонометрией' },
  { id: 'butterfly', name: 'Бабочка', description: 'Экспонента и гармоники формируют крылья' },
  { id: 'flower', name: 'Цветок', description: 'Поворот и повторение простых кривых' },
  { id: 'mountain', name: 'Гора', description: 'Многоугольники, сплайны и слои' },
  { id: 'planet', name: 'Планета', description: 'Эллиптические кольца и ограниченные волны' },
  { id: 'abstract', name: 'Гармонии', description: 'Рисунок из семейства кривых Лиссажу' },
  { id: 'nexus', name: 'NEXUS', description: 'Собственный знак, построенный уравнениями' },
];
export function createArt(id: string): ArtProject {
  const objects: MathObject[] = [];
  const add = (e: string, n: string, c = colors.violet, fill = false, l = 0, g?: string) =>
    objects.push(item(e, n, c, fill, l, g));
  if (id === 'cat') {
    add('polygon((-1.75,1.5),(-1.95,3),(-.5,2))', 'Уши · левое', colors.paper, true, 0);
    add('polygon((1.75,1.5),(1.95,3),(.5,2))', 'Уши · правое', colors.paper, true, 0);
    add(circle(0, 0.35, 2), 'Голова', colors.paper, true, 1, colors.violet);
    for (const x of [-0.8, 0.8]) {
      add(ellipse(x, 0.65, 0.42, 0.58), `Глаза · ${x}`, colors.ink, true, 2);
      add(ellipse(x, 0.7, 0.12, 0.4), `Зрачки · ${x}`, colors.mint, true, 3);
      add(circle(x - 0.08, 0.92, 0.075), `Блики · ${x}`, colors.paper, true, 4);
    }
    add('polygon((-.24,-.15),(.24,-.15),(0,-.4))', 'Нос', colors.pink, true, 5);
    add('param(-.32+.32*cos(t),-.4-.22*sin(t),0,pi)', 'Морда · слева', colors.ink, false, 5);
    add('param(.32+.32*cos(t),-.4-.22*sin(t),0,pi)', 'Морда · справа', colors.ink, false, 5);
    for (let j = 0; j < 3; j++)
      for (const sign of [-1, 1])
        add(
          `segment((${sign * 0.8},${-0.25 - j * 0.24}),(${sign * 2.7},${0.2 - j * 0.65}))`,
          `Усы · ${sign}:${j}`,
          colors.paper,
          false,
          6,
        );
  } else if (id === 'heart') {
    add(
      'param(0.14*16*sin(t)^3,0.14*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t)),0,2*pi)',
      'Сердце',
      colors.pink,
      true,
      0,
      colors.violet,
    );
    add(
      'param(1.12*16*sin(t)^3/8,1.12*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t))/8,0,2*pi)',
      'Сердце · контур',
      colors.paper,
      false,
      1,
    );
  } else if (id === 'butterfly') {
    const r = '(exp(cos(t))-2*cos(4*t)-sin(t/12)^5)';
    add(
      `param(1.1*sin(t)*${r},1.1*cos(t)*${r},0,12*pi)`,
      'Крылья',
      colors.violet,
      true,
      0,
      colors.pink,
    );
    add(ellipse(0, 0, 0.16, 1.45), 'Тело', colors.paper, true, 1);
    add('bezier((0,1.4),(-.3,2.2),(-.8,2.6),(-.9,2))', 'Усики · левый', colors.gold, false, 2);
    add('bezier((0,1.4),(.3,2.2),(.8,2.6),(.9,2))', 'Усики · правый', colors.gold, false, 2);
  } else if (id === 'flower') {
    add('bezier((0,-3),(-.5,-1.5),(.2,-.8),(0,.2))', 'Стебель', colors.mint, false, 0);
    add('param(-.9+.9*cos(t),-1.7+.38*sin(t),0,2*pi)', 'Лист · левый', colors.mint, true, 0);
    add('param(.9+.9*cos(t),-2.3+.38*sin(t),0,2*pi)', 'Лист · правый', colors.mint, true, 0);
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4,
        c = Math.cos(angle),
        s = Math.sin(angle);
      add(
        `param((${c})*(1.25+.95*cos(t))-(${s})*.48*sin(t),.75+(${s})*(1.25+.95*cos(t))+(${c})*.48*sin(t),0,2*pi)`,
        `Лепестки · ${i + 1}`,
        i % 2 ? colors.pink : colors.violet,
        true,
        1 + i,
        colors.paper,
      );
    }
    add(circle(0, 0.75, 0.55), 'Середина', colors.gold, true, 12, colors.paper);
  } else if (id === 'mountain') {
    add(circle(1.6, 1.9, 0.72), 'Солнце', colors.gold, true, 0, colors.pink);
    add(
      'polygon((-3.5,-2),(-1.5,1.4),(.5,-2))',
      'Горы · дальняя',
      colors.blue,
      true,
      1,
      colors.violet,
    );
    add(
      'polygon((-1.7,-2),(1.1,2.4),(3.7,-2))',
      'Горы · главная',
      colors.violet,
      true,
      2,
      colors.ink,
    );
    add(
      'polygon((.08,.78),(1.1,2.4),(2.05,.82),(1.1,1.32),(.8,.65))',
      'Снег',
      colors.paper,
      true,
      3,
    );
    add(
      'spline((-3.5,-2.2),(-2,-1.9),(0,-2.4),(2,-2),(3.5,-2.3))',
      'Долина',
      colors.mint,
      false,
      4,
    );
  } else if (id === 'planet') {
    add('param(3.3*cos(t),.76*sin(t)+.12*cos(t),0,pi)', 'Кольца · сзади', colors.gold, false, 0);
    add(circle(0, 0, 2), 'Планета', colors.violet, true, 1, colors.pink);
    for (let j = -3; j <= 3; j++)
      add(
        `y=.22*sin(x*1.4)+(${j * 0.48}) {x^2+y^2<3.9}`,
        `Атмосфера · ${j}`,
        colors.paper,
        false,
        2,
      );
    add(
      'param(3.3*cos(t),.76*sin(t)+.12*cos(t),pi,2*pi)',
      'Кольца · спереди',
      colors.gold,
      false,
      3,
    );
    for (const [x, y] of [
      [-2.8, 2.3],
      [2.8, 2.2],
      [-3, -1.7],
      [2.8, -2],
      [-1.8, 2.8],
      [1.7, -2.7],
    ]) {
      add(`segment((${x - 0.08},${y}),(${x + 0.08},${y}))`, 'Звёзды', colors.paper, false, 4);
      add(`segment((${x},${y - 0.1}),(${x},${y + 0.1}))`, 'Звёзды', colors.paper, false, 4);
    }
  } else if (id === 'abstract') {
    for (let i = 0; i < 12; i++) {
      const phase = (i * Math.PI) / 18;
      add(
        `param(2.5*sin(3*t+(${phase})),2.5*sin(2*t),0,2*pi)`,
        `Гармоники · ${i + 1}`,
        [colors.violet, colors.mint, colors.pink, colors.blue][i % 4],
        false,
        i,
      );
      objects.at(-1)!.opacity = 0.5;
      objects.at(-1)!.width = 1.3;
    }
  } else if (id === 'nexus') {
    add(
      'polygon((-2,-2),(-2,2),(-1.45,2),(1.45,-1.12),(1.45,2),(2,2),(2,-2),(1.45,-2),(-1.45,1.12),(-1.45,-2))',
      'Знак NEXUS',
      colors.violet,
      true,
      1,
      colors.pink,
    );
    add('param(3.1*cos(t),2.7*sin(t),.2,2.8)', 'Орбита · верх', colors.mint, false, 0);
    add('param(3.1*cos(t),2.7*sin(t),3.3,5.9)', 'Орбита · низ', colors.gold, false, 0);
  } else throw new Error('Рисунок не найден');
  const catalog = ART_CATALOG.find((a) => a.id === id)!;
  return {
    id,
    name: catalog.name,
    description: catalog.description,
    objects,
    bounds: [-4, 4, -3.5, 3.5],
  };
}
export const ART_MOTION: Partial<MotionSettings> = {
  order: 'layers',
  transition: 'smart',
  preset: 'smooth',
  appearanceSpeed: 0.9,
  transformSpeed: 0.8,
};
