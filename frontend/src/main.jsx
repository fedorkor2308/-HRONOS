import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import store from './store';
import './index.css';
import App from './App';
import { getInitialTheme, applyTheme } from './utils/theme';


applyTheme(getInitialTheme());   // before the first render, so a dark-theme user never sees a white flash


const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);

// same as index.js in usof, vite just calls it main.jsx
// .jsx extension is required in vite (CRA allowed jsx inside .js files, vite does not)
// <Provider store={store}> gives every component access to the redux store
// <BrowserRouter> lets every component use routes and links
// <React.StrictMode> runs effects twice in dev to catch bugs, so api calls can show up twice in the network tab