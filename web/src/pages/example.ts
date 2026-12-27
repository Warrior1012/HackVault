import type { Idea } from '../../../shared/types';
export const EXAMPLE: Idea = {
  title: 'CropGuard',
  problem: 'Small farmers lose a large part of their crops because plant diseases are noticed too late and experts are far away.',
  audience: 'small farmers in rural areas',
  solution: 'A phone app where a farmer photographs a leaf, gets the likely disease and treatment advice in their own language, even without internet.',
  features: ['Leaf image disease detection', 'Treatment recommendations', 'Offline model on phone', 'Regional language voice advice', 'Outbreak map for nearby villages'],
  tech: ['Flutter', 'TensorFlow Lite', 'Firebase'],
  domain: 'Agriculture',
};
