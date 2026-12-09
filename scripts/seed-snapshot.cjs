const fs = require('node:fs');
const mongoose = require('mongoose');
require('dotenv').config({ quiet: true });
(async () => {
  const uri = process.env.MONGODB_URI || '';
  const parsed = new URL(uri);
  if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_local')) throw new Error('Seed only supports a local development database ending in _local');
  const data = JSON.parse(fs.readFileSync(process.argv[2] || '.local/production-snapshot.json', 'utf8'));
  await mongoose.connect(uri);
  for (const name of ['quotes', 'songs', 'wishitems']) {
    const collection = mongoose.connection.db.collection(name);
    for (const row of data[name] || []) {
      row._id = new mongoose.Types.ObjectId(row._id);
      for (const key of ['createdAt', 'updatedAt']) if (row[key]) row[key] = new Date(row[key]);
      await collection.updateOne({ _id: row._id }, { $setOnInsert: row }, { upsert: true });
    }
    console.log(`${name}: ${await collection.countDocuments()} local records`);
  }
  await mongoose.disconnect();
})().catch(error => { console.error(error.message); process.exitCode = 1; });
