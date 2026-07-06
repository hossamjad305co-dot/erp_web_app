const https = require('https');

https.get('https://erp-web-app-8jyb.vercel.app/', (res) => {
  console.log('Status Code:', res.statusCode);
  console.log('Headers:', res.headers);
  
  // If redirect, fetch the location
  if (res.headers.location) {
    console.log('\nFollowing redirect to:', res.headers.location);
    https.get(res.headers.location, (res2) => {
      console.log('Status Code:', res2.statusCode);
      console.log('Headers:', res2.headers);
    });
  }
}).on('error', console.error);
