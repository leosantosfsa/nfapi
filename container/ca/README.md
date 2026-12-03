# Cadeias confiáveis adicionais (ICP-Brasil e intermediárias do Ambiente Nacional)

Raízes e intermediárias oficiais adicionais em que o transporte mTLS confia, além das raízes públicas do Node.

1. As SEFAZ estaduais usam certificados de servidor emitidos sob a ICP-Brasil, que não estão nos repositórios públicos (Mozilla/Node).
2. Alguns webservices do Ambiente Nacional da NF-e (`www.nfe.fazenda.gov.br` e `hom1.nfe.fazenda.gov.br`) enviam cadeias incompletas durante o handshake TLS 1.2 (omitindo certificados cross-signed ou intermediárias oficiais). Para manter `rejectUnauthorized: true` sem falhas `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` / `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, incluímos as respectivas CAs oficiais assinadas por raízes já presentes no Node (`ISRG Root X1`, `ISRG Root X2` e `GlobalSign Root R46`).

| Arquivo | Titular | Validade | SHA-256 | Motivo |
|---|---|---|---|---|
| `icp-brasil-raiz-v10.pem` | Autoridade Certificadora Raiz Brasileira v10 | até 01/07/2032 | `6E:0B:FF:06:9A:26:99:4C:15:DE:2C:48:88:CC:54:AF:84:88:2E:54:95:B7:FB:F6:6B:E9:CC:FF:EC:74:89:F6` | Raiz ICP-Brasil (SEFAZ estaduais) |
| `isrg-root-yr-x1.pem` | ISRG Root YR (cross-signed por ISRG Root X1) | até 02/09/2032 | `07:26:39:D0:B1:40:D5:BF:FA:E1:6A:D9:C3:F6:CC:60:86:04:06:21:F5:1E:E6:1A:6D:46:A8:91:5C:07:CF:76` | Cadeia incompleta em `www.nfe.fazenda.gov.br` (Let's Encrypt `YR2` / manifestação em produção) |
| `isrg-root-ye-x2.pem` | ISRG Root YE (cross-signed por ISRG Root X2) | até 02/09/2032 | `0F:C0:90:1C:CA:2B:AE:9E:9F:DB:B0:2D:50:D0:2F:10:94:F7:B3:66:72:08:69:91:B9:E8:97:62:6D:C4:85:F0` | Prevenção para renovações ECDSA Generation Y (`YE1`/`YE2`) em servidores `gov.br` |
| `ac-serpro-ar46-ov-tls-2025.pem` | AC SERPRO AR46 OV TLS CA 2025 (sob GlobalSign Root R46) | até 15/10/2030 | `F2:70:95:D0:B4:0D:F7:65:59:94:04:01:1C:F8:B1:67:DA:06:26:0E:81:DD:A7:27:F1:63:EF:08:22:10:71:E4` | Cadeia incompleta em `hom1.nfe.fazenda.gov.br` (manifestação/distribuição em homologação) |

Origens oficiais:
- `icp-brasil-raiz-v10.pem`: repositório oficial da AC Raiz / ITI.
- `isrg-root-yr-x1.pem` e `isrg-root-ye-x2.pem`: URLs AIA da Let's Encrypt (`http://yr.i.lencr.org/` e `http://ye.i.lencr.org/`).
- `ac-serpro-ar46-ov-tls-2025.pem`: URL AIA da GlobalSign/SERPRO (`http://secure.globalsign.com/cacert/acserproar46ovtlsca2025.crt`).

Para conferir o SHA-256 de qualquer arquivo antes de confiar:

```bash
openssl x509 -in icp-brasil-raiz-v10.pem -noout -fingerprint -sha256
```
