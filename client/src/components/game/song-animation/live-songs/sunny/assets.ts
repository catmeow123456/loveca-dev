import sky from './sky.webp';
import heart from './sunheart.webp';

export const sunnyTextures = [sky, heart] as const;
export const loadSunny = () => import('./sunlight');
