# Theme fonts

## Alibaba PuHuiTi 3.0

`alibaba-puhuiti-3-55-regular-latin.woff2` and
`alibaba-puhuiti-3-65-medium-latin.woff2` are Latin subsets of Alibaba PuHuiTi
3.0 (阿里巴巴普惠体 3.0), version 3.01, used by the Shenzhen 2037 theme.

Copyright © 2020-2023 Alibaba (China) Co., Ltd. The font is published by Alibaba
Design under a licence that permits free use, including commercial use and web
embedding, without modification of the typeface design for resale. See
<https://fonts.alibabagroup.com/> for the current terms and the full font
download.

The subsets were produced with `pyftsubset` from fonttools, keeping Basic Latin,
Latin-1 Supplement, Latin Extended-A, general punctuation, currency symbols,
arrows and common mathematical operators:

```sh
pyftsubset AlibabaPuHuiTi-3-55-Regular.ttf \
  --unicodes='U+0000-00FF,U+0100-017F,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20A0-20CF,U+2122,U+2190-2193,U+2212,U+2215,U+2260-2265,U+FEFF,U+FFFD' \
  --flavor=woff2 \
  --layout-features='*' \
  --no-hinting \
  --desubroutinize \
  --output-file=alibaba-puhuiti-3-55-regular-latin.woff2
```

The theme lists the locally installed full font first, so CJK text is covered
wherever the full font is present.
