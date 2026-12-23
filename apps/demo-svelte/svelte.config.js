const sveltePreprocess = require('svelte-preprocess');
const svelteNativePreprocessor = require('svelte-native-preprocessor');

module.exports = {
  compilerOptions: {
    namespace: 'foreign',
  },
  preprocess: [sveltePreprocess({ typescript: { compilerOptions: { ignoreDeprecations: '6.0' } } }), svelteNativePreprocessor()],
};
