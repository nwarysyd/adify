import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? ''

// In-memory mock fallback when Supabase credentials are not configured
function createMockSupabase() {
  const tables = new Map<string, Record<string, unknown>[]>()
  const buckets = new Map<string, Map<string, string>>()

  const getBucket = (name: string) => {
    let b = buckets.get(name)
    if (!b) {
      b = new Map<string, string>()
      buckets.set(name, b)
    }
    return b
  }

  return {
    from(table: string) {
      return {
        select() {
          const rows = tables.get(table) ?? []
          return {
            eq(col: string, val: unknown) {
              const filtered = rows.filter((r) => r[col] === val)
              return {
                limit(n: number) {
                  return Promise.resolve({ data: filtered.slice(0, n), error: null })
                },
                then(resolve: (v: { data: Record<string, unknown>[]; error: null }) => void) {
                  return Promise.resolve({ data: filtered, error: null }).then(resolve)
                },
              }
            },
            limit(n: number) {
              return Promise.resolve({ data: rows.slice(0, n), error: null })
            },
          }
        },
        insert(records: Record<string, unknown> | Record<string, unknown>[]) {
          const rows = tables.get(table) ?? []
          const arr = Array.isArray(records) ? records : [records]
          tables.set(table, [...rows, ...arr])
          return Promise.resolve({ data: arr, error: null })
        },
      }
    },
    storage: {
      from(bucket: string) {
        const b = getBucket(bucket)
        return {
          async list() {
            return {
              data: Array.from(b.keys()).map((name) => ({ name })),
              error: null,
            }
          },
          async createSignedUrl(name: string, _expiresIn: number) {
            void _expiresIn
            const url = b.get(name) ?? null
            return {
              data: url ? { signedUrl: url } : null,
              error: url ? null : { message: 'File not found' },
            }
          },
          async upload(name: string, file: File | Blob) {
            if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
              const objectUrl = URL.createObjectURL(file)
              b.set(name, objectUrl)
            }
            return { data: { path: name }, error: null }
          },
        }
      },
    },
  }
}

const isConfigured = /^https?:\/\//i.test(supabaseUrl) && supabaseAnonKey.length > 0

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const supabase: SupabaseClient<any, 'public', any> = isConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  : (createMockSupabase() as unknown as SupabaseClient<any, 'public', any>)
