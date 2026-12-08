import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PageParams } from '@/lib/api/page'
import type { CompanyRequest, CompanyResponse, NovaPoshtaKeyRequest, NpSenderRequest } from '@/lib/api/types'
import { parcelKeys } from '@/features/parcels/queries'
import {
  createCompany,
  getCompany,
  getCurrentCompany,
  listCompanies,
  setCompanyActive,
  setCompanyNpKey,
  setCompanyNpSender,
  setCompanyPhotos,
  setCompanyPublicTracking,
  setCompanyTelegramBot,
  setCompanyCurrency,
  setCompanyOnlinePayments, setCompanyReferral, setCompanyReports, setCompanyMessengers,
  setCompanyMoves,
  setCompanyParcels,
  syncNovaPoshta,
  updateCompany,
} from './api'

export const companyKeys = {
  all: ['companies'] as const,
  list: (params: PageParams) => ['companies', 'list', params] as const,
  detail: (id: number) => ['companies', 'detail', id] as const,
}

export function useCompanies(params: PageParams) {
  return useQuery({
    queryKey: companyKeys.list(params),
    queryFn: () => listCompanies(params),
    placeholderData: keepPreviousData,
  })
}

export function useCompany(id: number | undefined) {
  return useQuery({
    queryKey: companyKeys.detail(id ?? 0),
    queryFn: () => getCompany(id!),
    enabled: id != null,
  })
}

export function useCurrentCompany(enabled = true) {
  return useQuery({ queryKey: ['companies', 'current'] as const, queryFn: getCurrentCompany, enabled })
}

function useCompanyMutation<TVars>(mutationFn: (vars: TVars) => Promise<CompanyResponse>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: (company) => {
      if (company.id != null) queryClient.setQueryData(companyKeys.detail(company.id), company)
      queryClient.invalidateQueries({ queryKey: companyKeys.all })
      // an option turned on or off changes the company's tariff
      queryClient.invalidateQueries({ queryKey: ['billing'] })
    },
  })
}

export function useCreateCompany() {
  return useCompanyMutation((body: CompanyRequest) => createCompany(body))
}

export function useUpdateCompany(id: number) {
  return useCompanyMutation((body: CompanyRequest) => updateCompany(id, body))
}

export function useSetCompanyActive(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyActive(id, value))
}

export function useSetCompanyPhotos(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyPhotos(id, value))
}

export function useSetCompanyParcels(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyParcels(id, value))
}

export function useSetCompanyMessengers(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyMessengers(id, value))
}

export function useSetCompanyReports(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyReports(id, value))
}

export function useSetCompanyReferral(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyReferral(id, value))
}

export function useSetCompanyOnlinePayments(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyOnlinePayments(id, value))
}

export function useSetCompanyCurrency(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyCurrency(id, value))
}

export function useSetCompanyMoves(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyMoves(id, value))
}

export function useSetCompanyTelegramBot(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyTelegramBot(id, value))
}

export function useSetCompanyPublicTracking(id: number) {
  return useCompanyMutation((value: boolean) => setCompanyPublicTracking(id, value))
}

export function useSetCompanyNpKey(id: number) {
  return useCompanyMutation((body: NovaPoshtaKeyRequest) => setCompanyNpKey(id, body))
}

export function useSetCompanyNpSender(id: number) {
  return useCompanyMutation((body: NpSenderRequest) => setCompanyNpSender(id, body))
}

export function useSyncNovaPoshta() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: syncNovaPoshta,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: parcelKeys.all }),
  })
}
