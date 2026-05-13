/**
 * DynamoDB service for storing user preferences and launch cache.
 */
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  ScanCommand,
  DeleteCommand,
  QueryCommand,
} = require('@aws-sdk/lib-dynamodb');

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const LAUNCHES_TABLE = process.env.LAUNCHES_TABLE || 'SpaceXLaunches';
const USER_PREFS_TABLE = process.env.USER_PREFS_TABLE || 'SpaceXUserPrefs';

// ── User Preferences ────────────────────────────────────────────────────────

async function getUserPrefs(userId) {
  const result = await docClient.send(
    new GetCommand({
      TableName: USER_PREFS_TABLE,
      Key: { userId },
    })
  );
  return result.Item || null;
}

async function saveUserPrefs(userId, prefs) {
  await docClient.send(
    new PutCommand({
      TableName: USER_PREFS_TABLE,
      Item: {
        userId,
        notifyMinutesBefore: prefs.notifyMinutesBefore || 60,
        notificationsEnabled: prefs.notificationsEnabled !== false,
        updatedAt: new Date().toISOString(),
        ...prefs,
      },
    })
  );
}

async function getAllUsersWithNotifications() {
  const result = await docClient.send(
    new ScanCommand({
      TableName: USER_PREFS_TABLE,
      FilterExpression: 'notificationsEnabled = :enabled',
      ExpressionAttributeValues: { ':enabled': true },
    })
  );
  return result.Items || [];
}

// ── Launch Cache ────────────────────────────────────────────────────────────

async function cacheLaunches(launches) {
  for (const launch of launches) {
    await docClient.send(
      new PutCommand({
        TableName: LAUNCHES_TABLE,
        Item: {
          launchId: launch.id,
          ...launch,
          cachedAt: new Date().toISOString(),
          ttl: Math.floor(Date.now() / 1000) + 86400, // 24-hour TTL
        },
      })
    );
  }
}

async function getCachedLaunches() {
  const result = await docClient.send(
    new ScanCommand({
      TableName: LAUNCHES_TABLE,
    })
  );
  return (result.Items || []).sort(
    (a, b) => new Date(a.netDate) - new Date(b.netDate)
  );
}

async function getNotifiedLaunches(userId) {
  const prefs = await getUserPrefs(userId);
  return prefs?.notifiedLaunches || [];
}

async function markLaunchNotified(userId, launchId) {
  const prefs = (await getUserPrefs(userId)) || { notifyMinutesBefore: 60, notificationsEnabled: true };
  const notified = prefs.notifiedLaunches || [];
  if (!notified.includes(launchId)) {
    notified.push(launchId);
  }
  await saveUserPrefs(userId, { ...prefs, notifiedLaunches: notified });
}

module.exports = {
  getUserPrefs,
  saveUserPrefs,
  getAllUsersWithNotifications,
  cacheLaunches,
  getCachedLaunches,
  getNotifiedLaunches,
  markLaunchNotified,
};
