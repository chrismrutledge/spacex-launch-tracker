/**
 * Scheduled event handler — triggered by CloudWatch Events every 15 minutes.
 *
 * Workflow:
 * 1. Fetch upcoming SpaceX launches
 * 2. Cache them in DynamoDB
 * 3. For each user with notifications enabled, check if any launch falls
 *    within their notification window
 * 4. Send proactive notifications for launches not yet notified
 */
const { getUpcomingLaunches } = require('./services/launchService');
const { cacheLaunches, getAllUsersWithNotifications, getNotifiedLaunches, markLaunchNotified } = require('./services/dynamoService');
const { sendLaunchNotification } = require('./services/notificationService');

async function handleScheduledEvent(event, context) {
  console.log('Running scheduled launch check...');

  // 1. Fetch upcoming launches
  let launches;
  try {
    launches = await getUpcomingLaunches(10);
    console.log(`Fetched ${launches.length} upcoming launches`);
  } catch (err) {
    console.error('Failed to fetch launches:', err);
    return { statusCode: 500, body: 'Failed to fetch launches' };
  }

  if (!launches.length) {
    console.log('No upcoming launches found');
    return { statusCode: 200, body: 'No launches' };
  }

  // 2. Cache launches in DynamoDB
  try {
    await cacheLaunches(launches);
  } catch (err) {
    console.warn('Failed to cache launches:', err.message);
  }

  // 3. Get all users with notifications enabled
  let users;
  try {
    users = await getAllUsersWithNotifications();
    console.log(`Found ${users.length} users with notifications enabled`);
  } catch (err) {
    console.error('Failed to get users:', err);
    return { statusCode: 500, body: 'Failed to get users' };
  }

  // 4. Check each launch against each user's notification window
  let notificationsSent = 0;
  const now = Date.now();

  for (const user of users) {
    const windowMs = (user.notifyMinutesBefore || 60) * 60 * 1000;
    let notifiedLaunches;

    try {
      notifiedLaunches = await getNotifiedLaunches(user.userId);
    } catch {
      notifiedLaunches = [];
    }

    for (const launch of launches) {
      if (!launch.netDate) continue;

      const launchTime = new Date(launch.netDate).getTime();
      const timeUntilLaunch = launchTime - now;

      // Launch is within the notification window and hasn't been notified yet
      if (
        timeUntilLaunch > 0 &&
        timeUntilLaunch <= windowMs &&
        !notifiedLaunches.includes(launch.id)
      ) {
        try {
          const minutesUntil = Math.round(timeUntilLaunch / 60000);
          await sendLaunchNotification(launch, minutesUntil);
          await markLaunchNotified(user.userId, launch.id);
          notificationsSent++;
          console.log(`Notification sent to ${user.userId} for ${launch.name}`);
        } catch (err) {
          console.error(`Failed to send notification for ${launch.name}:`, err.message);
        }
      }
    }
  }

  console.log(`Scheduled run complete. Notifications sent: ${notificationsSent}`);
  return {
    statusCode: 200,
    body: `Processed ${launches.length} launches, sent ${notificationsSent} notifications`,
  };
}

module.exports = { handleScheduledEvent };
