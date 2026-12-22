import { describe, expect, it } from 'vitest'
import { catalogueSql } from './kit-catalogue.ts'

// Invented products and prices: the real catalogue stays outside the repo.
const HEADER =
  'sort_order,name,description,sizes,price_cents,min_pieces,team_kit,leg_length_allowed,product_url'
const JERSEY = `1,A Jersey,"Short sleeve, rider's cut.",S|M,4000,5,True,False,https://example.com/a`

const csv = (...rows: string[]) => [HEADER, ...rows].join('\n')

describe('catalogueSql', () => {
  it('writes one upsert by name, with quotes escaped and empty cells as null', () => {
    const { sql, products } = catalogueSql(
      `\uFEFF${csv(JERSEY, '2,B Cap,,One size,2550,,false,true,')}\n`,
    )
    expect(products).toBe(2)
    expect(sql).toContain(
      `(1, 'A Jersey', 'Short sleeve, rider''s cut.', array['S', 'M'], 4000, 5, true, false, 'https://example.com/a'),`,
    )
    expect(sql).toContain(`(2, 'B Cap', null, array['One size'], 2550, null, false, true, null)`)
    expect(sql).toContain('on conflict (name) do update set')
    expect(sql).toMatch(/^-- .*\nbegin;[\s\S]*commit;\n$/)
  })

  it.each([
    ['1,A,,S,40.00,5,True,False,', 'Product 1: price_cents must be a whole number, not "40.00"'],
    ['1,A,,S,,5,True,False,', 'Product 1: price_cents must be a whole number, not ""'],
    ['1,A,,,4000,5,True,False,', 'Product 1: sizes is empty'],
    ['1,A,,S|S,4000,5,True,False,', 'Product 1: sizes repeats a size: S|S'],
    ['1,A,,S,4000,5,yes,False,', 'Product 1: team_kit must be True or False, not "yes"'],
    ['1,A,,S,4000,5,True,False,example.com', 'Product 1: product_url is not a link: example.com'],
    ['1,,,S,4000,5,True,False,', 'Product 1: name is empty'],
  ])('refuses %s', (row, message) => {
    expect(() => catalogueSql(csv(row))).toThrow(message)
  })

  it('refuses a repeated name, a missing column and an empty file', () => {
    expect(() => catalogueSql(csv(JERSEY, JERSEY))).toThrow('Product 2: "A Jersey" is listed twice')
    expect(() => catalogueSql('name,sizes\nA,S')).toThrow('The CSV has no column sort_order')
    expect(() => catalogueSql(HEADER)).toThrow('The CSV has no products.')
  })
})
