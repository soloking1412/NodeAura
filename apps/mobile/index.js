import { AppRegistry } from 'react-native';
import React from 'react';
import { AppNavigator } from './src/navigation/AppNavigator';

function App() {
  return <AppNavigator />;
}

AppRegistry.registerComponent('NodeAura', () => App);
