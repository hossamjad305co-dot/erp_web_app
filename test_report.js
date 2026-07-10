// test_report.js
const { PostgresDbService } = require('./src/services/db/postgres-service');
const { ReportEngine } = require('./src/services/report-engine');
const { dbService } = require('./src/services/db');

async function test() {
  try {
    console.log('Initializing DB connection...');
    await dbService.initialize();
    console.log('Compiling dashboard_kpis report...');
    const result = await ReportEngine.compileReport(1, 'dashboard_kpis', {});
    console.log('Report result:', JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('Report failed:', err);
  } finally {
    process.exit(0);
  }
}
test();
