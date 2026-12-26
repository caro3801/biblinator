import '@fontsource-variable/schibsted-grotesk';
import { createApp } from 'vue';
import { createWebHistory } from 'vue-router';
import App from './App.vue';
import { creerRouteur } from './routeur.ts';
import './styles/jetons.css';
import './styles/base.css';

createApp(App).use(creerRouteur(createWebHistory())).mount('#app');
