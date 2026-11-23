
// Warm the complete StarNet Office while Hermes' dashboard is idle. Opening
// Office still uses its normal full renderer; its assets are already resident.
(function(){var warm=function(){try{if(window.StarnetOffice)window.StarnetOffice.preload();}catch(e){}};
 if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:1800});else setTimeout(warm,900);
})();
