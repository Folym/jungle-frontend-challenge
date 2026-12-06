import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import axios from 'axios'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { type Profile, type ProfileUpdate, type Wallet, type WalletSlot, type Wallets, avatarLimit, avatarTypes, passwordMaxLength, passwordMinLength, walletNetworks } from './account'
import { Button } from './components/ui/button'
import { validAvatarDataUrl } from './avatar'
import { accountApi, useSession, validateSession } from './account-api'
import type { Nft } from './market'
import { readSession } from './session'

function message(error: unknown) {
  return axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message ?? 'Não foi possível concluir a operação. Tente novamente.'
    : 'Não foi possível concluir a operação. Tente novamente.'
}

function favoritesQuery(userId: string | undefined) {
  return queryOptions({
    queryKey: ['favorites', userId] as const,
    queryFn: async ({ signal }) => (await accountApi.get<Nft[]>('/api/favorites', { signal })).data,
    enabled: Boolean(userId),
    retry: false,
  })
}

export function FavoriteButton({ nftId }: { nftId: string }) {
  const userId = useSession()?.id
  const client = useQueryClient()
  const options = favoritesQuery(userId)
  const favorites = useQuery(options)
  const selected = favorites.data?.some(({ id }) => id === nftId) ?? false
  const toggle = useMutation({
    mutationKey: ['private', userId, 'favorites'],
    mutationFn: async (remove: boolean) => {
      const path = `/api/favorites/${encodeURIComponent(nftId)}`
      return (remove ? await accountApi.delete<Nft[]>(path) : await accountApi.put<Nft[]>(path)).data
    },
    onSuccess: async (data) => {
      await client.cancelQueries({ queryKey: options.queryKey, exact: true })
      if (readSession()?.id === userId) client.setQueryData(options.queryKey, data)
    },
  })

  return (
    <div className="favorite-control">
      {!userId ? (
        <Link className="text-button" to="/login" search={{ next: `/nft/${nftId}` }}>Entre para favoritar</Link>
      ) : (
        <button type="button" className="text-button" aria-pressed={selected}
          disabled={favorites.isPending || favorites.isError || toggle.isPending}
          onClick={() => toggle.mutate(selected)}>
          {selected ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
        </button>
      )}
      {userId && favorites.isError && (
        <div role="alert">
          <p>Não foi possível carregar os favoritos.</p>
          <button type="button" className="text-button" onClick={() => void favorites.refetch()}>Tentar novamente</button>
        </div>
      )}
      {userId && toggle.isError && <p role="alert">{message(toggle.error)}</p>}
      {userId && toggle.isSuccess && <p role="status">{selected ? 'Favorito salvo.' : 'Favorito removido.'}</p>}
    </div>
  )
}

function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main-content" tabIndex={-1} className="account-grid">
      <nav className="account-menu" aria-label="Conta do colecionador">
        <Link to="/perfil">Perfil do colecionador</Link>
        <Link to="/carteiras">Carteiras</Link>
        <Link to="/perfil" hash="favoritos">Favoritos</Link>
      </nav>
      <section>{children}</section>
    </main>
  )
}

function fileData(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function ProfileForm({ profile, userId }: { profile: Profile; userId: string }) {
  const [changes, setChanges] = useState<ProfileUpdate>({})
  const avatar = changes.avatar === undefined ? profile.avatar : changes.avatar
  const [avatarError, setAvatarError] = useState('')
  const [reading, setReading] = useState(false)
  const feedbackId = useId()
  const avatarErrorId = useId()
  const client = useQueryClient()
  const save = useMutation({
    mutationKey: ['private', userId, 'profile'],
    mutationFn: async (values: ProfileUpdate) => (await accountApi.patch<Profile>('/api/profile', values)).data,
    async onSuccess(data) {
      await client.cancelQueries({ queryKey: ['profile', userId], exact: true })
      if (readSession()?.id !== userId) return
      client.setQueryData(['profile', userId], data)
      setChanges({})
      void validateSession().catch(() => {})
    },
  })

  function change<Field extends keyof ProfileUpdate>(field: Field, value: ProfileUpdate[Field]) {
    setChanges((previous) => {
      const next = { ...previous }
      if (value === profile[field]) delete next[field]
      else next[field] = value
      return next
    })
  }

  const hasChanges = Object.keys(changes).length > 0

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (hasChanges && !save.isPending && !reading) save.mutate(changes)
  }

  return (
    <form onSubmit={submit} aria-describedby={feedbackId}>
      {avatar && <img className="profile-avatar" src={avatar} alt="Avatar do colecionador" />}
      <div className="form-grid">
        <label className="field">Nome de exibição<input name="displayName" required minLength={2} maxLength={80} value={changes.displayName ?? profile.displayName} onChange={(event) => change('displayName', event.target.value)} disabled={save.isPending} /></label>
        <label className="field">Nome de usuário<input name="username" autoComplete="username" required minLength={2} maxLength={48} value={changes.username ?? profile.username} onChange={(event) => change('username', event.target.value)} disabled={save.isPending} /></label>
        <label className="field">E-mail<input name="email" type="email" autoComplete="email" required maxLength={254} value={changes.email ?? profile.email} onChange={(event) => change('email', event.target.value)} disabled={save.isPending} readOnly={!profile.canChangeEmail} /></label>
        <label className="field">Nome ENS<input name="ens" maxLength={80} placeholder="nome.eth" value={changes.ens ?? profile.ens} onChange={(event) => change('ens', event.target.value)} disabled={save.isPending} /></label>
        <label className="field">Avatar
          <input type="file" accept={avatarTypes.join(',')} disabled={reading || save.isPending} aria-describedby={avatarErrorId}
            aria-invalid={Boolean(avatarError)} onChange={async (event) => {
              const file = event.target.files?.[0]
              if (!file) return
              event.target.value = ''
              if (!avatarTypes.includes(file.type) || file.size > avatarLimit) {
                setAvatarError('Escolha uma imagem PNG, JPEG ou WebP de até 256 KiB.')
                return
              }
              setAvatarError('')
              setReading(true)
              try {
                const data = await fileData(file)
                if (!(await validAvatarDataUrl(data))) {
                  setAvatarError('O arquivo não contém uma imagem válida ou está corrompido.')
                  return
                }
                change('avatar', data)
              } catch {
                setAvatarError('Não foi possível ler a imagem.')
              } finally {
                setReading(false)
              }
            }} />
        </label>
      </div>
      {avatar && <button className="text-button" type="button" disabled={reading || save.isPending} onClick={() => { change('avatar', null); setAvatarError('') }}>Remover avatar</button>}
      <p id={avatarErrorId}>{avatarError && <span role="alert">{avatarError}</span>}</p>
      <div className="account-feedback" id={feedbackId}>
        {save.isError && <p role="alert">{message(save.error)}</p>}
        {save.isSuccess && <p role="status">Perfil atualizado.</p>}
      </div>
      <Button type="submit" disabled={reading || save.isPending || !hasChanges}>{save.isPending ? 'Salvando…' : 'Salvar alterações'}</Button>
    </form>
  )
}

function PasswordForm({ userId }: { userId: string }) {
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>()
  const feedbackId = useId()
  const change = useMutation({
    mutationKey: ['private', userId, 'password'],
    gcTime: 0,
    mutationFn: async (values: { currentPassword: string; newPassword: string }) => {
      await accountApi.patch('/api/profile/password', values)
    },
  })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const currentPassword = String(data.get('currentPassword'))
    const newPassword = String(data.get('newPassword'))
    if (newPassword !== data.get('confirmation')) {
      setFeedback({ text: 'As novas senhas precisam ser iguais.', error: true })
      return
    }
    setFeedback(undefined)
    try {
      await change.mutateAsync({ currentPassword, newPassword })
      form.reset()
      setFeedback({ text: 'Senha alterada.', error: false })
    } catch (error) {
      setFeedback({ text: message(error), error: true })
    } finally {
      change.reset()
    }
  }

  return (
    <form className="account-section" onSubmit={(event) => void submit(event)}>
      <h2>Alterar senha</h2>
      <div className="form-grid">
        <label className="field">Senha atual<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
        <label className="field">Nova senha<input name="newPassword" type="password" autoComplete="new-password" required minLength={passwordMinLength} maxLength={passwordMaxLength} /></label>
        <label className="field">Confirmar nova senha<input name="confirmation" type="password" autoComplete="new-password" required minLength={passwordMinLength} maxLength={passwordMaxLength} aria-describedby={feedbackId} /></label>
      </div>
      <div className="account-feedback" id={feedbackId}>
        {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
      </div>
      <button className="button" disabled={change.isPending}>Alterar senha</button>
    </form>
  )
}

function FavoritesList({ userId }: { userId: string }) {
  const favorites = useQuery(favoritesQuery(userId))
  return (
    <section id="favoritos" className="account-section">
      <h2>Favoritos</h2>
      {favorites.isPending && <p role="status">Carregando favoritos…</p>}
      {favorites.isError && <LoadError text="Não foi possível carregar os favoritos." retry={favorites.refetch} />}
      {favorites.data?.length === 0 && <p>Você ainda não tem favoritos.</p>}
      {Boolean(favorites.data?.length) && (
        <ul>{favorites.data?.map((item) => <li key={item.id}><Link className="text-button" to="/nft/$id" params={{ id: item.id }}>{item.name}</Link></li>)}</ul>
      )}
    </section>
  )
}

function LoadError({ text, retry }: { text: string; retry: () => unknown }) {
  return (
    <div role="alert">
      <p>{text}</p>
      <button className="text-button" type="button" onClick={() => void retry()}>Tentar novamente</button>
    </div>
  )
}

export function ProfilePage() {
  const userId = useSession()?.id
  const profile = useQuery({
    queryKey: ['profile', userId],
    queryFn: async ({ signal }) => (await accountApi.get<Profile>('/api/profile', { signal })).data,
    enabled: Boolean(userId),
    retry: false,
  })
  return (
    <AccountLayout>
      <h1>Perfil do colecionador</h1>
      {userId && profile.isPending && <p role="status">Carregando perfil…</p>}
      {profile.isError && <LoadError text="Não foi possível carregar o perfil." retry={profile.refetch} />}
      {userId && profile.data && (
        <>
          <ProfileForm key={userId} profile={profile.data} userId={userId} />
          {profile.data.canChangePassword && <PasswordForm key={`password:${userId}`} userId={userId} />}
        </>
      )}
      {userId && <FavoritesList userId={userId} />}
    </AccountLayout>
  )
}

function WalletForm({ slot, wallet, userId }: { slot: WalletSlot; wallet?: Wallet; userId: string }) {
  const client = useQueryClient()
  const feedbackId = useId()
  const titleId = useId()
  const title = slot === 'primary' ? 'Carteira principal' : 'Carteira secundária'
  const save = useMutation({
    mutationKey: ['private', userId, 'wallets', slot],
    mutationFn: async (values: Wallet) => (await accountApi.put<Wallets>(`/api/wallets/${slot}`, values)).data,
    async onSuccess(data) {
      const queryKey = ['wallets', userId]
      await client.cancelQueries({ queryKey, exact: true })
      if (readSession()?.id === userId) {
        client.setQueryData<Wallets>(queryKey, (previous) => ({ ...data, ...previous, [slot]: data[slot] }))
      }
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const network = walletNetworks.find((value) => value === data.get('network'))
    if (network) save.mutate({ network, nickname: String(data.get('nickname')), address: String(data.get('address')) })
  }

  return (
    <form className="account-section" aria-labelledby={titleId} aria-describedby={feedbackId} onSubmit={submit}>
      <h2 id={titleId}>{title}</h2>
      <div className="form-grid">
        <label className="field">Apelido da carteira<input name="nickname" required minLength={2} maxLength={48} defaultValue={wallet?.nickname} /></label>
        <label className="field">Rede
          <select name="network" required defaultValue={wallet?.network ?? ''}>
            <option value="" disabled>Selecione uma rede</option>
            {walletNetworks.map((network) => <option key={network}>{network}</option>)}
          </select>
        </label>
        <label className="field">Endereço da carteira<input name="address" required maxLength={44} defaultValue={wallet?.address} /></label>
      </div>
      <div className="account-feedback" id={feedbackId}>
        {save.isError && <p role="alert">{message(save.error)}</p>}
        {save.isSuccess && <p role="status">Carteira atualizada.</p>}
      </div>
      <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar carteira'}</Button>
    </form>
  )
}

export function WalletsPage() {
  const userId = useSession()?.id
  const wallets = useQuery({
    queryKey: ['wallets', userId],
    queryFn: async ({ signal }) => (await accountApi.get<Wallets>('/api/wallets', { signal })).data,
    enabled: Boolean(userId),
    retry: false,
  })
  return (
    <AccountLayout>
      <h1>Carteiras</h1>
      {userId && wallets.isPending && <p role="status">Carregando carteiras…</p>}
      {wallets.isError && <LoadError text="Não foi possível carregar as carteiras." retry={wallets.refetch} />}
      {userId && wallets.data && (
        <>
          <WalletForm key={`primary:${userId}`} slot="primary" wallet={wallets.data.primary} userId={userId} />
          <WalletForm key={`secondary:${userId}`} slot="secondary" wallet={wallets.data.secondary} userId={userId} />
        </>
      )}
    </AccountLayout>
  )
}
