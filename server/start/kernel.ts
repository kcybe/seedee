import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'

server.errorHandler(() => import('#exceptions/handler'))
server.use([() => import('#middleware/door_middleware'), () => import('@adonisjs/cors/cors_middleware')])
router.use([() => import('@adonisjs/core/bodyparser_middleware'), () => import('@adonisjs/auth/initialize_auth_middleware')])

export const middleware = router.named({
  member: () => import('#middleware/member_middleware'),
  media: () => import('#middleware/media_middleware'),
})
