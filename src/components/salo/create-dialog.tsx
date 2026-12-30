'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { useWallet } from '@/lib/wallet'
import { TokenAvatar } from './token-avatar'
import type { TokenView } from '@/lib/token-view'

interface CreateDialogProps {
  open: boolean
  onClose: () => void
}

export function CreateDialog({ open, onClose }: CreateDialogProps) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const address = useWallet((s) => s.address)

  const [name, setName] = useState('')
  const [symbol, setSymbol] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  const symbolValid = /^[A-Z0-9]{2,10}$/.test(symbol.toUpperCase())
  const nameValid = name.trim().length >= 2 && name.trim().length <= 32
  const canSubmit = nameValid && symbolValid && !busy

  async function submit() {
    if (!canSubmit) return
    setBusy(true)
    try {
      const res = await fetch('/api/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          symbol: symbol.trim().toUpperCase(),
          description: description.trim(),
          creator: address ?? 'anon_degen',
        }),
      })
      const json = (await res.json()) as { error?: string; token?: TokenView }
      if (!res.ok || !json.token) {
        toast({
          title: 'Не вийшло створити токен',
          description: json.error ?? 'Спробуй інші дані',
          variant: 'destructive',
        })
        return
      }
      toast({
        title: `Токен ${json.token.symbol} створено!`,
        description: 'Тепер качай криву — до градації потрібно 85 SOL',
      })
      setName('')
      setSymbol('')
      setDescription('')
      await queryClient.invalidateQueries({ queryKey: ['tokens'] })
      await queryClient.invalidateQueries({ queryKey: ['stats'] })
      onClose()
    } catch {
      toast({
        title: 'Помилка мережі',
        description: 'Спробуй ще раз',
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md bg-popover border-border">
        <DialogHeader>
          <DialogTitle className="font-display">Створити токен</DialogTitle>
          <DialogDescription>
            Заповни форму — і твій токен одразу з’явиться на кривій
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
            <TokenAvatar seed={symbol + name} symbol={symbol || '??'} size={56} />
            <div className="min-w-0 text-xs text-muted-foreground">
              <div className="text-sm font-semibold text-foreground">
                {symbol ? `$${symbol.toUpperCase()}` : 'ТІКЕР'}
              </div>
              Так виглядатиме твій аватар
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="token-name">Назва</Label>
            <Input
              id="token-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Напр. Ковбаска"
              maxLength={32}
              className="bg-muted border-border"
            />
            {!nameValid && name.length > 0 && (
              <p className="text-xs text-destructive">2–32 символи</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="token-symbol">Тікер</Label>
            <Input
              id="token-symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              placeholder="Напр. KOVBA"
              maxLength={10}
              className="bg-muted border-border font-mono"
            />
            {!symbolValid && symbol.length > 0 && (
              <p className="text-xs text-destructive">
                2–10 латинських літер або цифр, без пробілів
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="token-desc">Опис (необов’язково)</Label>
            <Textarea
              id="token-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Чому твій токен полетить?"
              maxLength={240}
              rows={3}
              className="bg-muted border-border resize-none"
            />
          </div>

          <Button
            onClick={submit}
            disabled={!canSubmit}
            className="w-full h-11 font-bold text-base"
          >
            {busy ? 'Створення…' : 'Створити токен'}
          </Button>
          <p className="text-center text-[10px] text-muted-foreground">
            Комісія за створення: 0 (демо-режим)
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
