import { suggestedRoute } from '../frontend/src/routing.js';
const result=await suggestedRoute({lat:7.1904,lng:8.1345},{lat:7.195,lng:8.125},[{lat:7.193498,lng:8.132285,hazard_radius_m:150}]);
console.log(JSON.stringify({remaining:result.remaining,avoided:result.avoided,distance:result.distance,points:result.points.length}));
if(result.remaining || result.avoided!==1)process.exitCode=1;
