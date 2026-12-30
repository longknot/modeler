import { start } from './app.mjs';
import { vehicle } from './car.mjs';
import { compileGates } from './course.mjs';
import { landscape } from './world.mjs';

start(() => {
  const gates = compileGates();
  return { gates, world: landscape(gates), car: vehicle() };
});
