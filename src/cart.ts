import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { accountApi } from './account-api'
import { cartSubtotal, type Cart, type CartLine } from './market'
import { readSession } from './session'

export function cartQuery() {
  return queryOptions({
    queryKey: ['cart', readSession()?.id ?? null] as const,
    queryFn: async ({ signal }) => (await accountApi.get<Cart>('/api/cart', { signal })).data,
    retry: false,
  })
}

export function useCartMutation() {
  const client = useQueryClient()
  const { queryKey } = cartQuery()

  return useMutation({
    mutationKey: ['private', queryKey[1], 'cart'],
    mutationFn: async ({ mode, line }: { mode: 'add' | 'set'; line: CartLine }) => {
      if ((readSession()?.id ?? null) !== queryKey[1]) throw new Error('A sessão mudou.')
      const { nftId, editionId, quantity } = line
      if (mode === 'add') return (await accountApi.post<Cart>('/api/cart/items', line)).data
      const url = `/api/cart/items/${encodeURIComponent(nftId)}/${encodeURIComponent(editionId)}`
      return quantity === 0
        ? (await accountApi.delete<Cart>(url)).data
        : (await accountApi.patch<Cart>(url, { quantity })).data
    },
    onMutate: async ({ mode, line }) => {
      await client.cancelQueries({ queryKey, exact: true })
      const previous = client.getQueryData<Cart>(queryKey)
      if (mode === 'set' && previous) {
        const items = previous.items.flatMap((item) => {
          if (item.nftId !== line.nftId || item.editionId !== line.editionId) return [item]
          return line.quantity ? [{ ...item, quantity: line.quantity }] : []
        })
        client.setQueryData<Cart>(queryKey, { ...previous, items, subtotal: cartSubtotal(items) })
      }
      return { previous, queryKey }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous && context.queryKey[1] === (readSession()?.id ?? null)) client.setQueryData(context.queryKey, context.previous)
    },
    onSuccess: (cart, _variables, context) => {
      if (context.queryKey[1] === (readSession()?.id ?? null)) client.setQueryData(context.queryKey, cart)
    },
  })
}

export function cartError(error: unknown) {
  return axios.isAxiosError<{ message: string }>(error)
    ? error.response?.data.message ?? 'Não foi possível atualizar o carrinho. Tente novamente.'
    : 'Não foi possível atualizar o carrinho. Tente novamente.'
}
