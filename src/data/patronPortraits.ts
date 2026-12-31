// 本プロジェクト独自の絵柄。人物の設定と小物の組み合わせは出典なし

/** パトロンの胸像を組み立てる部品 */
export interface PatronLook {
  /** 立場（画面には出さない。絵のモチーフ） */
  role: string;
  age: 'young' | 'middle' | 'old';
  /** まつ毛と口紅を描く */
  lashes: boolean;
  skin: 'light' | 'tan' | 'deep';
  hairColor: 'brown' | 'blond' | 'gray' | 'red' | 'black' | 'white';
  hair:
    | 'wavy'
    | 'swept'
    | 'flowing'
    | 'bald'
    | 'ponytail'
    | 'bob'
    | 'bun'
    | 'medium'
    | 'curly'
    | 'short';
  headwear:
    | 'crown'
    | 'topHat'
    | 'wizardHat'
    | 'bandana'
    | 'captainCap'
    | 'beret'
    | 'tiara'
    | 'featherCap'
    | 'mortarboard'
    | 'helmet';
  outfit:
    | 'royal'
    | 'coat'
    | 'robe'
    | 'apron'
    | 'uniform'
    | 'smock'
    | 'gown'
    | 'tunic'
    | 'academic'
    | 'armor';
  prop:
    | 'scepter'
    | 'coin'
    | 'staff'
    | 'hammer'
    | 'spyglass'
    | 'brush'
    | 'fan'
    | 'lute'
    | 'book'
    | 'sword';
  eyewear: 'none' | 'glasses' | 'monocle';
  beard: 'none' | 'mustache' | 'full' | 'long';
}

/** パトロンの ID ごとの見た目 */
export const PATRON_LOOKS: Readonly<Record<string, PatronLook>> = {
  'p-ruby-emerald': {
    role: '女王',
    age: 'middle',
    lashes: true,
    skin: 'light',
    hairColor: 'red',
    hair: 'wavy',
    headwear: 'crown',
    outfit: 'royal',
    prop: 'scepter',
    eyewear: 'none',
    beard: 'none',
  },
  'p-sapphire-amethyst': {
    role: '商人',
    age: 'middle',
    lashes: false,
    skin: 'tan',
    hairColor: 'black',
    hair: 'swept',
    headwear: 'topHat',
    outfit: 'coat',
    prop: 'coin',
    eyewear: 'monocle',
    beard: 'mustache',
  },
  'p-emerald-jet': {
    role: '魔術師',
    age: 'old',
    lashes: false,
    skin: 'light',
    hairColor: 'white',
    hair: 'flowing',
    headwear: 'wizardHat',
    outfit: 'robe',
    prop: 'staff',
    eyewear: 'none',
    beard: 'long',
  },
  'p-ruby-amethyst': {
    role: '鍛冶師',
    age: 'middle',
    lashes: false,
    skin: 'deep',
    hairColor: 'black',
    hair: 'bald',
    headwear: 'bandana',
    outfit: 'apron',
    prop: 'hammer',
    eyewear: 'none',
    beard: 'full',
  },
  'p-sapphire-jet': {
    role: '船長',
    age: 'middle',
    lashes: true,
    skin: 'tan',
    hairColor: 'brown',
    hair: 'ponytail',
    headwear: 'captainCap',
    outfit: 'uniform',
    prop: 'spyglass',
    eyewear: 'none',
    beard: 'none',
  },
  'p-ruby-sapphire-emerald': {
    role: '画家',
    age: 'young',
    lashes: true,
    skin: 'light',
    hairColor: 'blond',
    hair: 'bob',
    headwear: 'beret',
    outfit: 'smock',
    prop: 'brush',
    eyewear: 'none',
    beard: 'none',
  },
  'p-sapphire-emerald-amethyst': {
    role: '貴婦人',
    age: 'old',
    lashes: true,
    skin: 'deep',
    hairColor: 'gray',
    hair: 'bun',
    headwear: 'tiara',
    outfit: 'gown',
    prop: 'fan',
    eyewear: 'none',
    beard: 'none',
  },
  'p-emerald-amethyst-jet': {
    role: '楽師',
    age: 'young',
    lashes: false,
    skin: 'tan',
    hairColor: 'red',
    hair: 'medium',
    headwear: 'featherCap',
    outfit: 'tunic',
    prop: 'lute',
    eyewear: 'none',
    beard: 'none',
  },
  'p-ruby-amethyst-jet': {
    role: '学者',
    age: 'young',
    lashes: true,
    skin: 'deep',
    hairColor: 'black',
    hair: 'curly',
    headwear: 'mortarboard',
    outfit: 'academic',
    prop: 'book',
    eyewear: 'glasses',
    beard: 'none',
  },
  'p-ruby-sapphire-jet': {
    role: '騎士',
    age: 'young',
    lashes: false,
    skin: 'light',
    hairColor: 'blond',
    hair: 'short',
    headwear: 'helmet',
    outfit: 'armor',
    prop: 'sword',
    eyewear: 'none',
    beard: 'none',
  },
};
