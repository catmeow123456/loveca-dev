// 独立进程中只观察注册阶段。由真实入口展开循环、共享配置和委托注册，不执行任何结算。
const { Module } = require('node:module');
const { getCallSites } = require('node:util');
const { register } = require('tsx/cjs/api');

const loader = register({ namespace: 'battle-log-audit' });
const interceptors = [];
const registrations = [];
try {
  for (const [registry, method] of [
    ['starter', 'registerPendingAbilityStarterHandler'],
    ['activated', 'registerActivatedAbilityHandler'],
  ]) {
    const file = loader.resolve(
      `../src/application/card-effects/runtime/${registry}-registry.ts`,
      __filename
    );
    if (require.cache[file]) throw new Error(`注册表已提前加载 ${file}`);
    const observer = new Module(file);
    observer.loaded = true;
    observer.exports[method] = (abilityId) => {
      const workflow = getCallSites(16, { sourceMap: false })
        .map(
          ({ scriptName }) => scriptName.replaceAll('\\', '/').split('/card-effects/workflows/')[1]
        )
        .find(Boolean);
      if (!workflow) throw new Error(`找不到注册来源 ${abilityId}`);
      registrations.push({ registry, abilityId, workflow });
    };
    require.cache[file] = observer;
    interceptors.push(file);
  }
  loader.require('../src/application/card-effect-runner.ts', __filename);
  const { runAudit } = loader.require('./lib/battle-log-inventory.ts', __filename);
  runAudit(registrations, process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  for (const file of interceptors) delete require.cache[file];
  loader.unregister();
}
