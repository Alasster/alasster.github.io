// Only class bindings are used. No public API and no database binding.
export {PasswordRoom} from './password-room.mjs'
export {LaunchRoom} from './rooms.mjs'
export default {fetch(){return new Response(null,{status:404})}}
