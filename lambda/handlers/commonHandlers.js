/**
 * Common Alexa intent handlers: Launch, Help, Cancel, Stop, Session End, Error.
 */
const Alexa = require('ask-sdk-core');

const LaunchRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'LaunchRequest';
  },
  handle(handlerInput) {
    const speech =
      'Welcome to SpaceX Launch Tracker! ' +
      'You can ask me about the next SpaceX launch, list upcoming launches, ' +
      'or set notifications to alert you before a launch. What would you like to do?';

    return handlerInput.responseBuilder
      .speak(speech)
      .reprompt('Try saying "what is the next launch" or "set notifications for one hour before".')
      .withSimpleCard('SpaceX Launch Tracker', 'Ask about launches or set notifications!')
      .getResponse();
  },
};

const HelpIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.HelpIntent'
    );
  },
  handle(handlerInput) {
    const speech =
      'Here\'s what I can do. ' +
      'Say "next launch" to hear about the next SpaceX launch. ' +
      'Say "upcoming launches" to hear the full schedule. ' +
      'Say "set notifications to 30 minutes before" to get alerts before launches. ' +
      'Say "check my notifications" to see your current settings. ' +
      'Say "stop notifications" to turn them off. ' +
      'What would you like to do?';

    return handlerInput.responseBuilder
      .speak(speech)
      .reprompt('What would you like to know about SpaceX launches?')
      .getResponse();
  },
};

const CancelAndStopIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      (Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.CancelIntent' ||
        Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.StopIntent')
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak('Goodbye! Happy launch watching!')
      .getResponse();
  },
};

const FallbackIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'AMAZON.FallbackIntent'
    );
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder
      .speak(
        "I'm not sure about that. " +
        'Try asking "what is the next launch" or "set notifications for one hour before".'
      )
      .reprompt('What would you like to know about SpaceX launches?')
      .getResponse();
  },
};

const SessionEndedRequestHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'SessionEndedRequest';
  },
  handle(handlerInput) {
    console.log(`Session ended: ${JSON.stringify(handlerInput.requestEnvelope.request)}`);
    return handlerInput.responseBuilder.getResponse();
  },
};

const ErrorHandler = {
  canHandle() {
    return true;
  },
  handle(handlerInput, error) {
    console.error('Error handled:', error.message, error.stack);
    return handlerInput.responseBuilder
      .speak("Sorry, something went wrong. Please try again.")
      .reprompt('Please try again.')
      .getResponse();
  },
};

module.exports = {
  LaunchRequestHandler,
  HelpIntentHandler,
  CancelAndStopIntentHandler,
  FallbackIntentHandler,
  SessionEndedRequestHandler,
  ErrorHandler,
};
