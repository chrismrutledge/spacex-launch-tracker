/**
 * Alexa intent handlers for querying SpaceX launch information.
 */
const Alexa = require('ask-sdk-core');
const { getUpcomingLaunches, getNextLaunch } = require('../services/launchService');

// ── Next Launch Intent ──────────────────────────────────────────────────────

const NextLaunchIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'NextLaunchIntent'
    );
  },
  async handle(handlerInput) {
    try {
      const launch = await getNextLaunch();

      if (!launch) {
        return handlerInput.responseBuilder
          .speak("I couldn't find any upcoming SpaceX launches right now. Please try again later.")
          .getResponse();
      }

      const dateStr = formatLaunchDate(launch.netDate);
      const speech = `The next SpaceX launch is ${launch.mission || launch.name}. ` +
        `It's a ${launch.vehicle} launching from ${launch.launchSite}` +
        (dateStr ? `, scheduled for ${dateStr}.` : '.') +
        (launch.missionDescription ? ` ${launch.missionDescription}` : '') +
        ' Would you like to hear about more upcoming launches?';

      return handlerInput.responseBuilder
        .speak(speech)
        .reprompt('Would you like to hear about more upcoming launches, or set a launch notification?')
        .withSimpleCard('Next SpaceX Launch', `${launch.mission || launch.name}\n${launch.vehicle}\n${dateStr || 'TBD'}`)
        .getResponse();
    } catch (err) {
      console.error('NextLaunchIntent error:', err);
      return handlerInput.responseBuilder
        .speak("I'm having trouble getting launch data right now. Please try again in a few minutes.")
        .getResponse();
    }
  },
};

// ── Upcoming Launches Intent ────────────────────────────────────────────────

const UpcomingLaunchesIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'UpcomingLaunchesIntent'
    );
  },
  async handle(handlerInput) {
    try {
      const launches = await getUpcomingLaunches(5);

      if (!launches.length) {
        return handlerInput.responseBuilder
          .speak("I couldn't find any upcoming SpaceX launches right now.")
          .getResponse();
      }

      let speech = `Here are the next ${launches.length} SpaceX launches. `;
      const cardLines = [];

      launches.forEach((launch, i) => {
        const dateStr = formatLaunchDate(launch.netDate);
        speech += `${i + 1}. ${launch.mission || launch.name}, ` +
          `${launch.vehicle}` +
          (dateStr ? `, ${dateStr}. ` : '. ');
        cardLines.push(`${i + 1}. ${launch.mission || launch.name} - ${launch.vehicle} - ${dateStr || 'TBD'}`);
      });

      speech += 'Would you like to set notifications for any of these?';

      return handlerInput.responseBuilder
        .speak(speech)
        .reprompt('Would you like to set launch notifications?')
        .withSimpleCard('Upcoming SpaceX Launches', cardLines.join('\n'))
        .getResponse();
    } catch (err) {
      console.error('UpcomingLaunchesIntent error:', err);
      return handlerInput.responseBuilder
        .speak("I'm having trouble getting launch data right now. Please try again later.")
        .getResponse();
    }
  },
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatLaunchDate(isoDate) {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  if (isNaN(date.getTime())) return null;

  const options = {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  };

  return date.toLocaleDateString('en-US', options);
}

module.exports = {
  NextLaunchIntentHandler,
  UpcomingLaunchesIntentHandler,
};
