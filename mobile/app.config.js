const appJson = require('./app.json');

module.exports = ({ config }) => {
  const baseUrl = process.env.EXPO_WEB_BASE_URL || '';
  return {
    ...appJson.expo,
    ...config,
    web: {
      ...appJson.expo.web,
      bundler: 'metro',
      output: 'single',
    },
    experiments: {
      ...appJson.expo.experiments,
      ...(baseUrl ? { baseUrl } : {}),
    },
  };
};
