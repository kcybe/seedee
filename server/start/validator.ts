import vine, { SimpleMessagesProvider } from '@vinejs/vine'

vine.messagesProvider = new SimpleMessagesProvider({
  'email.email': 'That doesn’t look like an email address',
  'password.minLength': 'Use at least 8 characters for the password',
  'new.minLength': 'Use at least 8 characters for the new password',
  'required': 'Something is missing: {{ field }}',
  'maxLength': 'That is too long: {{ field }}',
})
