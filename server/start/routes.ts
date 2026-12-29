import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const Accounts = () => import('#controllers/accounts_controller')
const Burned = () => import('#controllers/burned_controller')
const Discovery = () => import('#controllers/discovery_controller')
const Downloads = () => import('#controllers/downloads_controller')
const Home = () => import('#controllers/home_controller')
const Loved = () => import('#controllers/loved_controller')
const Lyrics = () => import('#controllers/lyrics_controller')
const Media = () => import('#controllers/media_controller')
const People = () => import('#controllers/people_controller')
const Plays = () => import('#controllers/plays_controller')
const Scrobbling = () => import('#controllers/scrobbling_controller')
const Server = () => import('#controllers/server_controller')
const Store = () => import('#controllers/store_controller')

router.group(() => {
  router.get('server', [Server, 'about'])
  router.get('home', [Home, 'home'])
  router.post('sign-up', [Accounts, 'signUp'])
  router.post('sign-in', [Accounts, 'signIn'])
  router.get('match', [Store, 'match']) // checks for itself: the starter disc is for everybody
  router.get('lyrics', [Lyrics, 'show']) // the same

  // Until somebody has made the first account, whoever is here is setting it up and may look around.
  router.group(() => {
    router.get('front', [Store, 'front'])
    router.get('search', [Store, 'search'])
    router.get('artist', [Store, 'artist'])
    router.get('album/:id', [Store, 'album'])
  }).prefix('store').use(middleware.member({ orFresh: true }))

  router.group(() => {
    router.post('sign-out', [Accounts, 'signOut'])
    router.patch('account', [Accounts, 'rename'])
    router.patch('account/preferences', [Accounts, 'prefer'])
    router.post('account/password', [Accounts, 'password'])
    router.post('account/delete', [Accounts, 'remove'])
    router.patch('server', [Accounts, 'rules'])
    router.post('music', [Store, 'upload'])
    router.post('shelf', [Store, 'add'])
    router.patch('shelf/:id', [Store, 'love'])
    router.delete('shelf/:id', [Store, 'remove'])
    router.post('shelf/:id/back', [Store, 'back'])
    router.post('loved', [Loved, 'add'])
    router.delete('loved/:song', [Loved, 'remove'])
    router.post('discs', [Burned, 'burn'])
    router.patch('discs/:id', [Burned, 'change'])
    router.post('discs/:id/songs', [Burned, 'add'])
    router.delete('discs/:id/songs/:song', [Burned, 'off'])
    router.get('downloads', [Downloads, 'index'])
    router.post('downloads/:id', [Downloads, 'retry'])
    router.get('people', [People, 'find'])
    router.get('people/:handle', [People, 'show'])
    router.patch('profile', [People, 'change'])
    router.put('profile/room', [People, 'furnish'])
    router.put('profile/picture', [People, 'portray'])
    router.delete('profile/picture', [People, 'unportray'])
    router.post('plays', [Plays, 'keep'])
    router.delete('plays', [Plays, 'clear'])
    router.get('replay', [Plays, 'replay'])
    router.get('rewind/:year', [Plays, 'rewind'])
    router.get('scrobbling', [Scrobbling, 'index'])
    router.post('scrobbling/listenbrainz', [Scrobbling, 'listenbrainz'])
    router.post('scrobbling/lastfm', [Scrobbling, 'lastfm'])
    router.post('scrobbling/lastfm/finish', [Scrobbling, 'finish'])
    router.delete('scrobbling/:service', [Scrobbling, 'remove'])
  }).use(middleware.member())

  // What the store finds for somebody
  router.group(() => {
    router.get('mixes', [Discovery, 'mixes'])
    router.post('radio', [Discovery, 'radio'])
    router.post('radio/:id', [Discovery, 'more'])
    router.post('samples', [Discovery, 'samples'])
    router.get('best/:id', [Discovery, 'best'])
    router.post('not-for-me', [Discovery, 'refuse'])
    router.delete('not-for-me', [Discovery, 'accept'])
    router.post('listen', [Discovery, 'listen'])
  }).prefix('store').use(middleware.member())

  // Songs and pictures, which take a key in the address
  router.group(() => {
    router.get('img', [Media, 'cover'])
    router.get('face', [Media, 'face'])
    router.get('portrait/:id', [People, 'portrait'])
    router.get('art', [Media, 'scans'])
    router.get('art/:kind', [Media, 'scan'])
    router.get('stream/:id', [Media, 'song'])
    router.get('loudness', [Media, 'loudness'])
  }).use(middleware.media())
}).prefix('api')
