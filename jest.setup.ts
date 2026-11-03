import '@testing-library/jest-dom'

// Testes nunca falam com a rede: a Calculadora oficial é sempre injetada/mocada.
process.env.CALCULADORA_RTC_BASE_URL = 'http://calculadora.invalid'
