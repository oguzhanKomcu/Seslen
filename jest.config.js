module.exports = {
  preset: '@react-native/jest-preset',
  // lucide-react-native, React Native için ES modül (.mjs) sunuyor; testlerde CommonJS sürümünü kullan.
  moduleNameMapper: {
    '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
  transformIgnorePatterns: ['node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-svg)/)'],
};
